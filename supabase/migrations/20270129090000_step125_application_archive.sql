-- =====================================================================
-- Step 125: EARLIER APPLICATIONS (Fall 2023 to Spring 2026).
-- ---------------------------------------------------------------------
-- The rounds the association received before the website's application
-- form, by Google Form or through a member's referral, kept so that the
-- reviewers of a later application from the same person can see it
-- (Privacy Policy, sections 7 and 15): the application, its documents
-- (CV, cover letter where one was given, written answer), its outcome and
-- the reviewers' notes, for four years after the end of its round
-- (`keep_until`). Nothing is deleted by itself: the Earlier Rounds page
-- lists what is due, and the President deletes it.
--
-- KEPT APART FROM public.applications ON PURPOSE. The website's key
-- numbers, the screening lock, the emails and every count of the live
-- rounds read that table, and none of them may change because old rounds
-- arrive.
--
-- NO PERSONAL DATA IN THIS FILE. The rows arrive through the workspace's
-- import (the `application-archive` function: the President, the Vice
-- President or the association account), never through a migration,
-- because the repository is public.
--
-- CLOSED TO THE BROWSER. Every read and write goes through the
-- `application-archive` function with the service role; the documents are
-- in the private bucket `application-archive`, opened by five-minute
-- links. Candidates Screening reads the same rows through
-- `admin-applications` to mark a candidate who applied before.
--
-- Safe to run twice. Deletes nothing, changes no existing row.
-- =====================================================================

-- ── 1. The applications ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.application_archive (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The package's own key, so an import run twice adds nothing twice.
  import_key          text NOT NULL UNIQUE,
  round_key           text NOT NULL CHECK (round_key ~ '^[0-9]{4}-(spring|fall)$'),
  round_label         text NOT NULL,
  source              text NOT NULL DEFAULT 'form' CHECK (source IN ('form', 'referral')),
  referred_by         text,
  submitted_at        timestamptz,
  full_name           text NOT NULL,
  email               text,
  bocconi_id          text,
  linkedin_url        text,
  study_year          text,
  programme           text,
  -- The divisions in the applicant's order of preference (equity, investment, macro, portfolio, quant).
  preferences         text[] NOT NULL DEFAULT '{}',
  operations_interest boolean,
  stage               text CHECK (stage IS NULL OR stage IN ('not_contacted', 'contacted', 'interview_scheduled', 'interviewed', 'on_hold')),
  outcome             text CHECK (outcome IS NULL OR outcome IN ('accepted', 'rejected', 'on_hold')),
  -- 'sheet': the round's own record; 'register': found on that semester's member register.
  outcome_source      text CHECK (outcome_source IS NULL OR outcome_source IN ('sheet', 'register')),
  accepted_in         text,
  communication       text,
  -- [{ text, link, language, original, edited }]: the reviewers' notes of that
  -- round, an Italian note in English with its original beside it.
  notes               jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(notes) = 'array'),
  details             jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  keep_until          date NOT NULL,
  imported_at         timestamptz NOT NULL DEFAULT now(),
  imported_by         uuid
);

CREATE INDEX IF NOT EXISTS application_archive_email_idx ON public.application_archive (lower(email));
CREATE INDEX IF NOT EXISTS application_archive_bocconi_idx ON public.application_archive (bocconi_id);
CREATE INDEX IF NOT EXISTS application_archive_round_idx ON public.application_archive (round_key);
CREATE INDEX IF NOT EXISTS application_archive_keep_idx ON public.application_archive (keep_until);

ALTER TABLE public.application_archive ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.application_archive FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.application_archive TO service_role;

-- ── 2. Their documents ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.application_archive_files (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  archive_id    uuid NOT NULL REFERENCES public.application_archive(id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('cv', 'cover_letter', 'answer')),
  -- The package's file id, so a document is never stored twice.
  file_key      text NOT NULL UNIQUE,
  storage_path  text NOT NULL,
  file_name     text NOT NULL,
  size_bytes    integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  content_type  text NOT NULL,
  sha256        text,
  added_at      timestamptz NOT NULL DEFAULT now(),
  added_by      uuid
);

CREATE INDEX IF NOT EXISTS application_archive_files_entry_idx ON public.application_archive_files (archive_id);

ALTER TABLE public.application_archive_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.application_archive_files FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.application_archive_files TO service_role;

-- ── 3. The private bucket ───────────────────────────────────────────
-- PDF and Word files of at most 10 MB, the kinds the forms took. No
-- policy: only the service role reaches it.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('application-archive', 'application-archive', false, 10485760,
        ARRAY['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'])
ON CONFLICT (id) DO UPDATE
   SET public = false, file_size_limit = 10485760,
       allowed_mime_types = ARRAY['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'];
