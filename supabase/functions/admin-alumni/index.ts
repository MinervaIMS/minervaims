import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { allowsWithDefaults } from '../_shared/access.ts';
import { audited } from '../_shared/activity.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { readJsonObject, UNREADABLE_BODY, type LooseBody } from '../_shared/request-body.ts';
import { ALUMNI_CAREER_KEYS } from '../_shared/alumni-careers.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Validation schemas
const AlumniSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, 'Name is required').max(100, 'Name too long').trim(),
  surname: z.string().min(1, 'Surname is required').max(100, 'Surname too long').trim(),
  graduation_year: z.number().int().min(1950, 'Graduation year too early').max(2100, 'Graduation year too far in future'),
  // Optional: an alumnus (e.g. a freshly appointed advisor) may not have a
  // current company on file yet.
  company: z.preprocess(
    (val) => (val === '' || val === null || val === undefined) ? null : val,
    z.string().max(200, 'Company name too long').trim().nullable()
  ),
  city: z.preprocess(
    (val) => (val === '' || val === null || val === undefined) ? null : val,
    z.string().max(100, 'City name too long').trim().nullable()
  ),
  linkedin_url: z.preprocess(
    (val) => (val === '' || val === null || val === undefined) ? null : val,
    z.string().max(500, 'LinkedIn URL too long').url('LinkedIn URL must be a valid URL').nullable()
  ).nullable(),
  job_area: z.preprocess(
    (val) => (val === '' || val === null || val === undefined) ? null : val,
    z.string().max(200, 'Job area too long').trim().nullable()
  ),
  // STEP 107: THE CAREER AREA. A key of the list chooses the area by hand
  // (kept until somebody changes it); null hands it back to the database,
  // which works it out from the job area and the employer. Left out (a
  // page opened before Step 107), the area is not touched at all.
  career_area: z.preprocess(
    (val) => (val === '' ? null : val),
    z.enum(ALUMNI_CAREER_KEYS).nullable().optional()
  ),
});

/** The career area fields to write: none when the page did not send one. */
const careerFields = (a: { career_area?: string | null }) =>
  a.career_area === undefined ? {} : { career_area: a.career_area, career_area_manual: a.career_area !== null };

const DeleteAlumniSchema = z.object({
  id: z.string().uuid('Valid alumni ID is required'),
});

const ActionSchema = z.enum(['create', 'update', 'delete', 'import']);

// STEP 113: IMPORT A FILE OF ALUMNI (People > Alumni > Import CSV). The page
// reads the file, matches each row to the directory and shows the reader
// what will change; these are the rows they confirmed. A row with an id
// carries only the fields that change (an empty cell never erases
// anything); a row without one is a new alumnus. Applied in one
// transaction by alumni_import, which copies every row first.
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const ImportRowSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100).optional(),
  surname: z.string().trim().min(1).max(100).optional(),
  graduation_year: z.number().int().min(1950).max(2100).optional(),
  company: optionalText(200),
  city: optionalText(100),
  linkedin_url: z.string().trim().max(500).url().nullable().optional(),
  job_area: optionalText(200),
  career_area: z.enum(ALUMNI_CAREER_KEYS).nullable().optional(),
}).strict().superRefine((r, ctx) => {
  if (!r.id && (!r.name || !r.surname || r.graduation_year === undefined)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A new alumnus needs a first name, a last name and a graduation year.' });
  }
});
const ImportSchema = z.array(ImportRowSchema).min(1).max(2000);
/** Only those who manage the directory, the President and the association account, import a file. */
const IMPORT_ROLES = ['admin', 'president'];

Deno.serve(audited('admin-alumni', async (req, audit) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify Supabase Auth token
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const token = authHeader.replace('Bearer ', '');
    
    // Verify user with Supabase Auth
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check if user has alumni access (full access roles + division heads)
    const isAdminEmail = user.email === 'as.minerva@unibocconi.it';
    const alumniAccessRoles = [
      'admin', 'president', 'vice_president', 'head_of_asset_management',
      'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant'
    ];
    
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id);

    const userRoleNames = userRoles?.map(r => r.role) || [];
    audit.actor(user, userRoleNames);
    // Step 124: today's list, unless the President changed this role's page (Role Permissions).
    const hasAlumniAccess = isAdminEmail || allowsWithDefaults(userRoleNames, null, ['people-alumni'], 'manage', alumniAccessRoles);

    if (!hasAlumniAccess) {
      return new Response(JSON.stringify({ error: 'Access denied' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get primary role for logging
    const priorityOrder = ['president', 'vice_president', 'admin', 'head_of_asset_management', 
      'head_of_equity', 'head_of_investment', 'head_of_macro', 'head_of_portfolio', 'head_of_quant'];
    const primaryRole = priorityOrder.find(r => userRoleNames.includes(r)) || userRoleNames[0] || 'member';

    // Parse request body
    // A body that is not a JSON object is refused as such (400), rather
    // than failing on the first property read from it and reaching the
    // catch-all as a 500. See _shared/request-body.ts.
    const parsedBody = await readJsonObject(req);
    if (!parsedBody) return new Response(JSON.stringify({ error: UNREADABLE_BODY }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const body = parsedBody as LooseBody;

    // Validate action
    const actionResult = ActionSchema.safeParse(body.action);
    if (!actionResult.success) {
      return new Response(JSON.stringify({ error: 'Invalid action', details: actionResult.error.format() }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const action = actionResult.data;
    audit.request(action, body);

    if (action === 'import') {
      if (!(isAdminEmail || userRoleNames.some((r) => IMPORT_ROLES.includes(r)))) {
        return new Response(JSON.stringify({ error: 'Only the President and the association account import a file of alumni.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const rows = ImportSchema.safeParse(body.rows);
      if (!rows.success) {
        return new Response(JSON.stringify({ error: 'Some rows of the file cannot be imported.', details: rows.error.format() }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data: imported, error: importError } = await supabase.rpc('alumni_import', { p_rows: rows.data, p_by: user.id });
      if (importError) {
        console.error('Import error:', importError);
        return new Response(JSON.stringify({ error: 'The file could not be imported. Nothing was changed.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const r = imported as { updated: number; added: number; unchanged: number };
      audit.subject(`${r.updated} updated and ${r.added} added`, null);
      return new Response(JSON.stringify({ success: true, result: imported }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Use different schema based on action
    const schema = action === 'delete' ? DeleteAlumniSchema : AlumniSchema;
    const alumniResult = schema.safeParse(body.alumni);
    if (!alumniResult.success) {
      console.error('Validation error:', alumniResult.error.format());
      return new Response(JSON.stringify({ error: 'Validation failed', details: alumniResult.error.format() }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const alumni = alumniResult.data as z.infer<typeof AlumniSchema>;

    console.log('Action:', action, 'Alumni ID:', alumni.id);

    let result;

    switch (action) {
      case 'create':
        result = await supabase
          .from('alumni')
          .insert({
            name: alumni.name,
            surname: alumni.surname,
            graduation_year: alumni.graduation_year,
            company: alumni.company,
            city: alumni.city || null,
            linkedin_url: alumni.linkedin_url || null,
            job_area: alumni.job_area || null,
            ...careerFields(alumni),
          })
          .select()
          .single();
        
        if (!result.error) {
          audit.subject(`${alumni.name} ${alumni.surname}`, result.data.id);
        }
        break;

      case 'update':
        if (!alumni.id) {
          return new Response(JSON.stringify({ error: 'Alumni ID is required for update' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        result = await supabase
          .from('alumni')
          .update({
            name: alumni.name,
            surname: alumni.surname,
            graduation_year: alumni.graduation_year,
            company: alumni.company,
            city: alumni.city || null,
            linkedin_url: alumni.linkedin_url || null,
            job_area: alumni.job_area || null,
            ...careerFields(alumni),
          })
          .eq('id', alumni.id)
          .select()
          .single();
        
        if (!result.error) {
          audit.subject(`${alumni.name} ${alumni.surname}`, alumni.id);
        }
        break;

      case 'delete':
        if (!alumni.id) {
          return new Response(JSON.stringify({ error: 'Alumni ID is required for delete' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        
        // Get alumni name before deleting for logging
        const { data: existingAlumni } = await supabase
          .from('alumni')
          .select('name, surname')
          .eq('id', alumni.id)
          .maybeSingle();
        
        result = await supabase
          .from('alumni')
          .delete()
          .eq('id', alumni.id);
        
        if (!result.error) {
          const alumniName = existingAlumni ? `${existingAlumni.name} ${existingAlumni.surname}` : null;
          audit.subject(alumniName, alumni.id);
        }
        break;

      default:
        return new Response(JSON.stringify({ error: 'Invalid action' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }

    if (result.error) {
      // Log the full error server-side only; the caller gets a generic
      // message so no table or constraint details leak to the client.
      console.error('Database error:', result.error);
      return new Response(JSON.stringify({ error: 'The operation could not be completed. Please review the data and try again.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Operation successful:', result.data);
    return new Response(JSON.stringify({ success: true, data: result.data }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('admin-alumni error:', error);
    return new Response(JSON.stringify({ error: 'An unexpected error occurred. Please try again.' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}));
