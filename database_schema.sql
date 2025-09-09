-- Database schema for clients and channels
-- Note: Clients are fetched from user_profiles table
-- This schema assumes user_profiles table already exists with:
-- userid (primary key), name, companyname fields

-- Channels table
CREATE TABLE IF NOT EXISTS channels (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    client_id UUID REFERENCES user_profiles(userid) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    channel_type VARCHAR(100) DEFAULT 'general', -- general, legal, financial, etc.
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id),
    is_active BOOLEAN DEFAULT true
);

-- Letters/Documents table (enhanced)
CREATE TABLE IF NOT EXISTS letters (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    client_id UUID REFERENCES user_profiles(userid) ON DELETE CASCADE,
    channel_id UUID REFERENCES channels(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    file_path TEXT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_size INTEGER,
    file_type VARCHAR(100),
    upload_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    uploaded_by UUID REFERENCES auth.users(id),
    status VARCHAR(50) DEFAULT 'uploaded', -- uploaded, processed, reviewed, etc.
    metadata JSONB, -- Additional file metadata
    tags TEXT[] -- Array of tags for categorization
);

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS idx_channels_client_id ON channels(client_id);
CREATE INDEX IF NOT EXISTS idx_channels_created_by ON channels(created_by);
CREATE INDEX IF NOT EXISTS idx_letters_client_id ON letters(client_id);
CREATE INDEX IF NOT EXISTS idx_letters_channel_id ON letters(channel_id);
CREATE INDEX IF NOT EXISTS idx_letters_uploaded_by ON letters(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_letters_status ON letters(status);

-- Row Level Security (RLS) policies
ALTER TABLE channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE letters ENABLE ROW LEVEL SECURITY;

-- Policies for channels
CREATE POLICY "Users can view all channels" ON channels
    FOR SELECT USING (true);

CREATE POLICY "Users can insert channels" ON channels
    FOR INSERT WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can update channels" ON channels
    FOR UPDATE USING (auth.uid() = created_by);

CREATE POLICY "Users can delete channels" ON channels
    FOR DELETE USING (auth.uid() = created_by);

-- Policies for letters
CREATE POLICY "Users can view all letters" ON letters
    FOR SELECT USING (true);

CREATE POLICY "Users can insert letters" ON letters
    FOR INSERT WITH CHECK (auth.uid() = uploaded_by);

CREATE POLICY "Users can update letters" ON letters
    FOR UPDATE USING (auth.uid() = uploaded_by);

CREATE POLICY "Users can delete letters" ON letters
    FOR DELETE USING (auth.uid() = uploaded_by);

-- Functions for updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for updated_at
CREATE TRIGGER update_channels_updated_at BEFORE UPDATE ON channels
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Note: Sample client data should be inserted into user_profiles table
-- Example structure for user_profiles table:
-- userid (UUID, primary key), name (VARCHAR), companyname (VARCHAR)
