-- CLEANED UP (December 2026): removed the statements that could never apply: four columns on auth.users (Supabase
-- does not let a project change that table), everything that needed the never-created
-- assessment_questions table (including follow_up_responses, which 018 creates properly),
-- and policies that filtered on profiles.user_id, a column that does not exist.
-- They failed on every database, the live one included, so removing them changes nothing
-- there. This file now applies to an empty database without an error, and CI checks that
-- (.github/workflows/e2e.yml). The removed text is in git history.

-- Expand database schema for institutional accounts and comprehensive assessment system
-- Based on pasted-text-3 (institutional features) and pasted-text-4 (question breakdown)
--
-- HISTORICAL NOTE (see ANDA + NeuRafiki audit, Section D): the
-- `DROP TABLE assessment_domains` / replacement-schema block below never
-- completed in production -- live assessment_domains is still on the
-- original 001 schema, with 974 real questions already seeded into it
-- (018_complete_institutional_followup_schema.sql has the full story).
-- That block has been commented out so this file can never be re-run
-- (in full or by copy-paste) and destroy the real, populated domains table.
-- organizations/organization_members below did apply successfully and are
-- live -- only the assessment_domains/assessment_questions block is dead.

-- Add account types and organization support

-- Create organizations table for institutional management
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    domain TEXT,
    admin_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    subscription_tier VARCHAR(20) DEFAULT 'free' CHECK (subscription_tier IN ('free', 'premium')),
    max_profiles INTEGER DEFAULT 5,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create organization members table for role-based access
CREATE TABLE IF NOT EXISTS organization_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('admin', 'teacher', 'hr_staff', 'member')),
    permissions JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(organization_id, user_id)
);

-- DEAD, NEVER RUN (see historical note at top of file). Left as a comment
-- for reference only -- do not uncomment. Live assessment_domains is the
-- original 001 schema; assessment_questions was never created at all.
--
-- DROP TABLE IF EXISTS assessment_domains CASCADE;
-- CREATE TABLE assessment_domains (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     name TEXT NOT NULL,
--     code TEXT UNIQUE NOT NULL,
--     age_group VARCHAR(20) NOT NULL CHECK (age_group IN ('toddler', 'child_adolescent', 'adult')),
--     age_min INTEGER NOT NULL,
--     age_max INTEGER NOT NULL,
--     question_count INTEGER NOT NULL,
--     description TEXT,
--     cultural_adaptations JSONB DEFAULT '{}',
--     created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
-- );
--
-- CREATE TABLE IF NOT EXISTS assessment_questions (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     domain_id UUID REFERENCES assessment_domains(id) ON DELETE CASCADE,
--     question_text TEXT NOT NULL,
--     question_type VARCHAR(20) DEFAULT 'likert' CHECK (question_type IN ('likert', 'yes_no', 'multiple_choice', 'scale')),
--     response_options JSONB NOT NULL,
--     age_group VARCHAR(20) NOT NULL CHECK (age_group IN ('toddler', 'child_adolescent', 'adult')),
--     respondent_type VARCHAR(20) DEFAULT 'self' CHECK (respondent_type IN ('self', 'parent', 'teacher', 'caregiver')),
--     cultural_context JSONB DEFAULT '{}',
--     scoring_weight DECIMAL(3,2) DEFAULT 1.0,
--     order_index INTEGER NOT NULL,
--     is_follow_up BOOLEAN DEFAULT FALSE,
--     baseline_question_id UUID REFERENCES assessment_questions(id),
--     created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
-- );

-- Create follow-up assessments table for longitudinal monitoring
CREATE TABLE IF NOT EXISTS follow_up_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    baseline_assessment_id UUID REFERENCES assessments(id) ON DELETE CASCADE,
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    follow_up_type VARCHAR(20) NOT NULL CHECK (follow_up_type IN ('weekly', 'monthly', 'quarterly', 'biannual')),
    scheduled_date DATE NOT NULL,
    completed_date DATE,
    status VARCHAR(20) DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'skipped')),
    progress_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create follow-up responses table

-- Create bulk enrollment table for organizations
CREATE TABLE IF NOT EXISTS bulk_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    uploaded_by UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    total_records INTEGER NOT NULL,
    processed_records INTEGER DEFAULT 0,
    failed_records INTEGER DEFAULT 0,
    status VARCHAR(20) DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed')),
    error_log JSONB DEFAULT '[]',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add organization_id to profiles for institutional management
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES auth.users(id);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS class_group TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS department TEXT;

-- Add organization_id to assessments
ALTER TABLE assessments ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_organizations_admin ON organizations(admin_user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org ON organization_members(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_follow_up_baseline ON follow_up_assessments(baseline_assessment_id);
CREATE INDEX IF NOT EXISTS idx_follow_up_profile ON follow_up_assessments(profile_id);
CREATE INDEX IF NOT EXISTS idx_profiles_org ON profiles(organization_id);
CREATE INDEX IF NOT EXISTS idx_assessments_org ON assessments(organization_id);

-- Enable RLS on new tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessment_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_up_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE bulk_enrollments ENABLE ROW LEVEL SECURITY;

-- RLS Policies for organizations
CREATE POLICY "Users can view their own organization" ON organizations
    FOR SELECT USING (admin_user_id = auth.uid());

CREATE POLICY "Users can update their own organization" ON organizations
    FOR UPDATE USING (admin_user_id = auth.uid());

CREATE POLICY "Users can insert organizations they admin" ON organizations
    FOR INSERT WITH CHECK (admin_user_id = auth.uid());

-- RLS Policies for organization members
CREATE POLICY "Organization members can view their membership" ON organization_members
    FOR SELECT USING (
        user_id = auth.uid() OR 
        organization_id IN (
            SELECT id FROM organizations WHERE admin_user_id = auth.uid()
        )
    );

CREATE POLICY "Organization admins can manage members" ON organization_members
    FOR ALL USING (
        organization_id IN (
            SELECT id FROM organizations WHERE admin_user_id = auth.uid()
        )
    );

-- RLS Policies for assessment domains (public read)
CREATE POLICY "Anyone can view assessment domains" ON assessment_domains
    FOR SELECT USING (true);

-- RLS Policies for assessment questions (public read)

-- RLS Policies for follow-up assessments


-- RLS Policies for follow-up responses


-- RLS Policies for bulk enrollments
CREATE POLICY "Organization admins can view their bulk enrollments" ON bulk_enrollments
    FOR SELECT USING (
        organization_id IN (
            SELECT id FROM organizations WHERE admin_user_id = auth.uid()
        )
    );

CREATE POLICY "Organization admins can manage their bulk enrollments" ON bulk_enrollments
    FOR ALL USING (
        organization_id IN (
            SELECT id FROM organizations WHERE admin_user_id = auth.uid()
        )
    );

-- Update existing RLS policies for profiles to include organization access
DROP POLICY IF EXISTS "Users can view their own profiles" ON profiles;

DROP POLICY IF EXISTS "Users can update their own profiles" ON profiles;

DROP POLICY IF EXISTS "Users can insert their own profiles" ON profiles;

-- Update existing RLS policies for assessments to include organization access
DROP POLICY IF EXISTS "Users can view their own assessments" ON assessments;

DROP POLICY IF EXISTS "Users can update their own assessments" ON assessments;

DROP POLICY IF EXISTS "Users can insert their own assessments" ON assessments;
