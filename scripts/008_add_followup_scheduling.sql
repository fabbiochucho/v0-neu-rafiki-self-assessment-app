-- CLEANED UP (December 2026): removed assessment_followup_responses (it pointed at the never-created
-- assessment_questions table, so it was never made) and the policies that filtered on
-- profiles.user_id, a column that does not exist. 016 adds the working policies.
-- They failed on every database, the live one included, so removing them changes nothing
-- there. This file now applies to an empty database without an error, and CI checks that
-- (.github/workflows/e2e.yml). The removed text is in git history.

-- Add follow-up assessment scheduling tables and logic

-- Create follow-up assessment schedules
CREATE TABLE IF NOT EXISTS assessment_followup_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  initial_assessment_id UUID REFERENCES assessment_results(id),
  followup_type VARCHAR(50) NOT NULL, -- 'weekly', 'monthly', 'quarterly', 'biannual'
  schedule_start DATE NOT NULL,
  next_scheduled_date DATE NOT NULL,
  last_completed_date DATE,
  status VARCHAR(20) DEFAULT 'active', -- 'active', 'paused', 'completed'
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Create follow-up assessment responses

-- Create follow-up results tracking
CREATE TABLE IF NOT EXISTS assessment_followup_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID REFERENCES assessment_followup_schedules(id) ON DELETE CASCADE,
  initial_result_id UUID REFERENCES assessment_results(id),
  followup_number INTEGER,
  domain_id UUID REFERENCES assessment_domains(id),
  previous_score DECIMAL(5,2),
  current_score DECIMAL(5,2),
  score_change DECIMAL(5,2),
  change_percentage DECIMAL(5,2),
  behavioral_changes TEXT,
  cognitive_progress TEXT,
  sensory_improvements TEXT,
  social_emotional_skills TEXT,
  adaptive_skills TEXT,
  recommendations TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX idx_followup_schedules_profile_id ON assessment_followup_schedules(profile_id);
CREATE INDEX idx_followup_schedules_next_date ON assessment_followup_schedules(next_scheduled_date);
CREATE INDEX idx_followup_results_schedule_id ON assessment_followup_results(schedule_id);

-- Enable RLS for follow-up tables
ALTER TABLE assessment_followup_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessment_followup_results ENABLE ROW LEVEL SECURITY;

-- RLS Policies for follow-up schedules


-- Similar policies for follow-up responses and results


