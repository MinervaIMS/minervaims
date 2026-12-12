-- =====================================================================
-- Step 133: TRADE IDEAS, LABELLED AS TRADE IDEAS.
-- ---------------------------------------------------------------------
-- A report's type is one of a fixed list (archive_files.report_type; the
-- labels are in report-meta.ts, mirrored for the edge functions). The list
-- had no type for trade ideas, so the Investment Research division's
-- "Trade Ideas - May 2025" was shown on its page, in llms-full.txt and in
-- its structured data as an "Investment Outlook": the one report that
-- shows the Society's trading work, filed as something else.
--
-- This migration:
--   1. lets the type be 'trade_ideas' (the check constraint);
--   2. gives that type to the Investment Research reports whose title
--      begins "Trade Ideas" and that still carry the division's default
--      type, after keeping a copy of what each row said (data_backup,
--      reason 'step133: trade ideas type'). A report somebody has already
--      given another type is left as it is;
--   3. corrects the label of the Investment Research figure, which counts
--      every report of the division and was called "Global Outlooks
--      published".
--
-- A report's address never changes (archive_files_address_guard). Its PDF
-- names its type among its keywords, so the reports changed here are
-- listed in Reports > Report Archive for a PDF update, as after any change
-- of a report's details; the original file is kept, as always.
--
-- Safe to run twice: the second run finds nothing left to change.
-- =====================================================================

-- 1. The values the type may take.
ALTER TABLE public.archive_files DROP CONSTRAINT IF EXISTS archive_files_report_type_check;
ALTER TABLE public.archive_files ADD CONSTRAINT archive_files_report_type_check
  CHECK (report_type IS NULL OR report_type IN
    ('equity_report', 'investment_outlook', 'trade_ideas', 'macro_report', 'fund_update', 'quant_paper'));

-- 2. A copy of each row first, once, then the type.
INSERT INTO public.data_backup (source, row_id, reason, row_data)
SELECT 'archive_files', f.id::text, 'step133: trade ideas type',
       jsonb_build_object('id', f.id, 'title', f.title, 'division', f.division::text,
                          'report_type', f.report_type, 'updated_at', f.updated_at)
  FROM public.archive_files f
 WHERE f.division::text = 'investment'
   AND f.report_type = 'investment_outlook'
   AND f.title ~* '^\s*trade ideas\M'
   AND NOT EXISTS (SELECT 1 FROM public.data_backup b
                    WHERE b.source = 'archive_files' AND b.row_id = f.id::text
                      AND b.reason = 'step133: trade ideas type');

UPDATE public.archive_files f
   SET report_type = 'trade_ideas'
 WHERE f.division::text = 'investment'
   AND f.report_type = 'investment_outlook'
   AND f.title ~* '^\s*trade ideas\M';

-- 3. The figure counts every Investment Research report: say so.
UPDATE public.key_numbers
   SET label = 'Reports published'
 WHERE slug = 'investment_outlooks'
   AND label = 'Global Outlooks published';
