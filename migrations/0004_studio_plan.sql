-- Studio tier for freelancers and small agencies (docs/BUSINESS_STRATEGY.md, plan table).
ALTER TYPE plan_tier ADD VALUE IF NOT EXISTS 'studio' BEFORE 'agency';
