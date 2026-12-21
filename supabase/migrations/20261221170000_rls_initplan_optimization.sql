-- RLS initplan optimization: wrap auth.uid() in (select auth.uid()) so the
-- planner evaluates it once per statement instead of once per row.
-- Also drops 3 duplicate indexes detected by the Supabase linter.
-- Idempotent: DROP POLICY IF EXISTS + CREATE POLICY.

BEGIN;

-- ============================================================
-- 1. activity_log
-- ============================================================

DROP POLICY IF EXISTS org_members_insert ON public.activity_log;
CREATE POLICY org_members_insert ON public.activity_log
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS org_members_read ON public.activity_log;
CREATE POLICY org_members_read ON public.activity_log
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 2. announcements
-- ============================================================

DROP POLICY IF EXISTS announcements_select ON public.announcements;
CREATE POLICY announcements_select ON public.announcements
  FOR SELECT TO authenticated
  USING (
    is_active
    AND starts_at <= now()
    AND (ends_at IS NULL OR ends_at > now())
    AND (
      organization_id IS NULL
      OR organization_id = (
        SELECT profiles.organization_id FROM profiles
        WHERE profiles.id = (SELECT auth.uid())
      )
    )
  );

-- ============================================================
-- 3. app_settings
-- ============================================================

DROP POLICY IF EXISTS app_settings_admin_write ON public.app_settings;
CREATE POLICY app_settings_admin_write ON public.app_settings
  FOR ALL TO authenticated
  USING (
    organization_id = (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
    AND (
      SELECT profiles.role FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    ) = 'admin'
  )
  WITH CHECK (
    organization_id = (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
    AND (
      SELECT profiles.role FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    ) = 'admin'
  );

DROP POLICY IF EXISTS app_settings_select ON public.app_settings;
CREATE POLICY app_settings_select ON public.app_settings
  FOR SELECT TO authenticated
  USING (
    organization_id = (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 4. audit_sections
-- ============================================================

DROP POLICY IF EXISTS managers_write ON public.audit_sections;
CREATE POLICY managers_write ON public.audit_sections
  FOR ALL TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('admin', 'manager')
    )
  );

DROP POLICY IF EXISTS org_members_read ON public.audit_sections;
CREATE POLICY org_members_read ON public.audit_sections
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 5. audit_signatures
-- ============================================================

DROP POLICY IF EXISTS org_members_insert_audit_signatures ON public.audit_signatures;
CREATE POLICY org_members_insert_audit_signatures ON public.audit_signatures
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS org_members_read_audit_signatures ON public.audit_signatures;
CREATE POLICY org_members_read_audit_signatures ON public.audit_signatures
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 6. audit_template_versions
-- ============================================================

DROP POLICY IF EXISTS managers_write ON public.audit_template_versions;
CREATE POLICY managers_write ON public.audit_template_versions
  FOR ALL TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('admin', 'manager')
    )
  );

DROP POLICY IF EXISTS org_members_read ON public.audit_template_versions;
CREATE POLICY org_members_read ON public.audit_template_versions
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 7. billing_requests
-- ============================================================

DROP POLICY IF EXISTS billing_request_read ON public.billing_requests;
CREATE POLICY billing_request_read ON public.billing_requests
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.is_active IS TRUE
        AND (
          p.role = 'superadmin'
          OR (p.organization_id = billing_requests.organization_id
              AND p.role IN ('admin', 'owner'))
        )
    )
  );

-- ============================================================
-- 8. channel_messages
-- ============================================================

DROP POLICY IF EXISTS managers_moderate_messages ON public.channel_messages;
CREATE POLICY managers_moderate_messages ON public.channel_messages
  FOR ALL TO authenticated
  USING (
    channel_id IN (
      SELECT c.id
      FROM channels c
      JOIN profiles p ON p.organization_id = c.organization_id
      WHERE p.id = (SELECT auth.uid())
        AND p.role IN ('admin', 'manager')
    )
  );

DROP POLICY IF EXISTS members_insert_messages ON public.channel_messages;
CREATE POLICY members_insert_messages ON public.channel_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND channel_id IN (
      SELECT channels.id FROM channels
      WHERE channels.organization_id IN (
        SELECT profiles.organization_id FROM profiles
        WHERE profiles.id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS org_members_read_messages ON public.channel_messages;
CREATE POLICY org_members_read_messages ON public.channel_messages
  FOR SELECT TO authenticated
  USING (
    channel_id IN (
      SELECT channels.id FROM channels
      WHERE channels.organization_id IN (
        SELECT profiles.organization_id FROM profiles
        WHERE profiles.id = (SELECT auth.uid())
      )
    )
  );

-- ============================================================
-- 9. channel_reads
-- ============================================================

DROP POLICY IF EXISTS users_manage_own_reads ON public.channel_reads;
CREATE POLICY users_manage_own_reads ON public.channel_reads
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- ============================================================
-- 10. channels
-- ============================================================

DROP POLICY IF EXISTS managers_manage_channels ON public.channels;
CREATE POLICY managers_manage_channels ON public.channels
  FOR ALL TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('admin', 'manager')
    )
  );

DROP POLICY IF EXISTS org_members_read_channels ON public.channels;
CREATE POLICY org_members_read_channels ON public.channels
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 11. document_versions
-- ============================================================

DROP POLICY IF EXISTS org_members_insert ON public.document_versions;
CREATE POLICY org_members_insert ON public.document_versions
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS org_members_read ON public.document_versions;
CREATE POLICY org_members_read ON public.document_versions
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 12. evidence_access_log
-- ============================================================

DROP POLICY IF EXISTS org_members_insert ON public.evidence_access_log;
CREATE POLICY org_members_insert ON public.evidence_access_log
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS org_members_read ON public.evidence_access_log;
CREATE POLICY org_members_read ON public.evidence_access_log
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 13. evidence_files
-- ============================================================

DROP POLICY IF EXISTS org_members_insert ON public.evidence_files;
CREATE POLICY org_members_insert ON public.evidence_files
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS org_members_read ON public.evidence_files;
CREATE POLICY org_members_read ON public.evidence_files
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 14. export_log
-- ============================================================

DROP POLICY IF EXISTS org_members_insert ON public.export_log;
CREATE POLICY org_members_insert ON public.export_log
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS org_members_read ON public.export_log;
CREATE POLICY org_members_read ON public.export_log
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 15. organizations
-- ============================================================

DROP POLICY IF EXISTS org_update_organizations_admin ON public.organizations;
CREATE POLICY org_update_organizations_admin ON public.organizations
  FOR UPDATE TO authenticated
  USING (
    id = current_org_id()
    AND EXISTS (
      SELECT 1 FROM profiles profile
      WHERE profile.id = (SELECT auth.uid())
        AND profile.organization_id = organizations.id
        AND profile.role = 'admin'
    )
  )
  WITH CHECK (
    id = current_org_id()
    AND EXISTS (
      SELECT 1 FROM profiles profile
      WHERE profile.id = (SELECT auth.uid())
        AND profile.organization_id = organizations.id
        AND profile.role = 'admin'
    )
  );

-- ============================================================
-- 16. profiles
-- ============================================================

DROP POLICY IF EXISTS profiles_select_org ON public.profiles;
CREATE POLICY profiles_select_org ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid()) OR organization_id = current_org_id()
  );

DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- ============================================================
-- 17. stores
-- ============================================================

DROP POLICY IF EXISTS org_update_stores_admin ON public.stores;
CREATE POLICY org_update_stores_admin ON public.stores
  FOR UPDATE TO authenticated
  USING (
    organization_id = current_org_id()
    AND EXISTS (
      SELECT 1 FROM profiles profile
      WHERE profile.id = (SELECT auth.uid())
        AND profile.organization_id = stores.organization_id
        AND profile.role = 'admin'
    )
  )
  WITH CHECK (
    organization_id = current_org_id()
    AND EXISTS (
      SELECT 1 FROM profiles profile
      WHERE profile.id = (SELECT auth.uid())
        AND profile.organization_id = stores.organization_id
        AND profile.role = 'admin'
    )
  );

-- ============================================================
-- 18. task_validations
-- ============================================================

DROP POLICY IF EXISTS managers_insert_task_validations ON public.task_validations;
CREATE POLICY managers_insert_task_validations ON public.task_validations
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role IN ('admin', 'manager')
    )
  );

DROP POLICY IF EXISTS org_members_read_task_validations ON public.task_validations;
CREATE POLICY org_members_read_task_validations ON public.task_validations
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT profiles.organization_id FROM profiles
      WHERE profiles.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 19. training_certificates
-- ============================================================

DROP POLICY IF EXISTS "Users can insert their own certificates" ON public.training_certificates;
CREATE POLICY "Users can insert their own certificates" ON public.training_certificates
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can read their own certificates" ON public.training_certificates;
CREATE POLICY "Users can read their own certificates" ON public.training_certificates
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- ============================================================
-- 20. training_chapters
-- ============================================================

DROP POLICY IF EXISTS training_chapters_manage_org ON public.training_chapters;
CREATE POLICY training_chapters_manage_org ON public.training_chapters
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM trainings training
      JOIN profiles profile ON profile.organization_id = training.organization_id
      WHERE training.id = training_chapters.training_id
        AND profile.id = (SELECT auth.uid())
        AND profile.role IN ('admin', 'manager')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM trainings training
      JOIN profiles profile ON profile.organization_id = training.organization_id
      WHERE training.id = training_chapters.training_id
        AND profile.id = (SELECT auth.uid())
        AND profile.role IN ('admin', 'manager')
    )
  );

DROP POLICY IF EXISTS training_chapters_select_org ON public.training_chapters;
CREATE POLICY training_chapters_select_org ON public.training_chapters
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM trainings training
      JOIN profiles profile ON profile.organization_id = training.organization_id
      WHERE training.id = training_chapters.training_id
        AND profile.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 21. training_quiz_questions
-- ============================================================

DROP POLICY IF EXISTS training_quiz_questions_manage_org ON public.training_quiz_questions;
CREATE POLICY training_quiz_questions_manage_org ON public.training_quiz_questions
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM trainings training
      JOIN profiles profile ON profile.organization_id = training.organization_id
      WHERE training.id = training_quiz_questions.training_id
        AND profile.id = (SELECT auth.uid())
        AND profile.role IN ('admin', 'manager')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM trainings training
      JOIN profiles profile ON profile.organization_id = training.organization_id
      WHERE training.id = training_quiz_questions.training_id
        AND profile.id = (SELECT auth.uid())
        AND profile.role IN ('admin', 'manager')
    )
  );

DROP POLICY IF EXISTS training_quiz_questions_select_org ON public.training_quiz_questions;
CREATE POLICY training_quiz_questions_select_org ON public.training_quiz_questions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM trainings training
      JOIN profiles profile ON profile.organization_id = training.organization_id
      WHERE training.id = training_quiz_questions.training_id
        AND profile.id = (SELECT auth.uid())
    )
  );

-- ============================================================
-- 22. user_badges
-- ============================================================

DROP POLICY IF EXISTS user_badges_self ON public.user_badges;
CREATE POLICY user_badges_self ON public.user_badges
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- ============================================================
-- 23. user_preferences
-- ============================================================

DROP POLICY IF EXISTS user_preferences_delete_self ON public.user_preferences;
CREATE POLICY user_preferences_delete_self ON public.user_preferences
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND organization_id = current_org_id());

DROP POLICY IF EXISTS user_preferences_insert_self ON public.user_preferences;
CREATE POLICY user_preferences_insert_self ON public.user_preferences
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND organization_id = current_org_id());

DROP POLICY IF EXISTS user_preferences_select_self ON public.user_preferences;
CREATE POLICY user_preferences_select_self ON public.user_preferences
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND organization_id = current_org_id());

DROP POLICY IF EXISTS user_preferences_update_self ON public.user_preferences;
CREATE POLICY user_preferences_update_self ON public.user_preferences
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND organization_id = current_org_id())
  WITH CHECK (user_id = (SELECT auth.uid()) AND organization_id = current_org_id());

-- ============================================================
-- 24. user_sessions
-- ============================================================

DROP POLICY IF EXISTS us_self_all ON public.user_sessions;
CREATE POLICY us_self_all ON public.user_sessions
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- ============================================================
-- 25. user_training_progress
-- ============================================================

DROP POLICY IF EXISTS managers_read_org_progress ON public.user_training_progress;
CREATE POLICY managers_read_org_progress ON public.user_training_progress
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role IN ('admin', 'manager')
        AND user_training_progress.training_id IN (
          SELECT trainings.id FROM trainings
          WHERE trainings.organization_id = p.organization_id
        )
    )
  );

DROP POLICY IF EXISTS training_progress_self_delete ON public.user_training_progress;
CREATE POLICY training_progress_self_delete ON public.user_training_progress
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS training_progress_self_insert ON public.user_training_progress;
CREATE POLICY training_progress_self_insert ON public.user_training_progress
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS training_progress_self_select ON public.user_training_progress;
CREATE POLICY training_progress_self_select ON public.user_training_progress
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS training_progress_self_update ON public.user_training_progress;
CREATE POLICY training_progress_self_update ON public.user_training_progress
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS utp_self_all ON public.user_training_progress;
CREATE POLICY utp_self_all ON public.user_training_progress
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- ============================================================
-- 26. users
-- ============================================================

DROP POLICY IF EXISTS users_insert_self ON public.users;
CREATE POLICY users_insert_self ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS users_select_self ON public.users;
CREATE POLICY users_select_self ON public.users
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS users_update_self ON public.users;
CREATE POLICY users_update_self ON public.users
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- ============================================================
-- 27. Duplicate indexes cleanup
-- ============================================================

DROP INDEX IF EXISTS public.idx_activity_log_org;
DROP INDEX IF EXISTS public.idx_training_certificates_training;
DROP INDEX IF EXISTS public.idx_training_certificates_user;

COMMIT;
