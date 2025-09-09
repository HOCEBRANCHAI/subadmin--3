-- Complete Database Setup for Client & Channel Management System
-- This script sets up all necessary tables, storage, and policies

-- ==============================================
-- 1. CREATE STORAGE BUCKET
-- ==============================================

-- Create the documents storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false, -- Set to true if you want public access
  52428800, -- 50MB file size limit
  ARRAY['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'image/jpeg', 'image/png']
) ON CONFLICT (id) DO NOTHING;

-- ==============================================
-- 2. CREATE TABLES
-- ==============================================

-- Channels table
CREATE TABLE IF NOT EXISTS channels (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    client_id UUID REFERENCES user_profiles(user_id) ON DELETE CASCADE,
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
    client_id UUID REFERENCES user_profiles(user_id) ON DELETE CASCADE,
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

-- ==============================================
-- 3. CREATE INDEXES
-- ==============================================

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS idx_channels_client_id ON channels(client_id);
CREATE INDEX IF NOT EXISTS idx_channels_created_by ON channels(created_by);
CREATE INDEX IF NOT EXISTS idx_channels_is_active ON channels(is_active);
CREATE INDEX IF NOT EXISTS idx_letters_client_id ON letters(client_id);
CREATE INDEX IF NOT EXISTS idx_letters_channel_id ON letters(channel_id);
CREATE INDEX IF NOT EXISTS idx_letters_uploaded_by ON letters(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_letters_status ON letters(status);
CREATE INDEX IF NOT EXISTS idx_letters_upload_date ON letters(upload_date);

-- ==============================================
-- 4. ENABLE ROW LEVEL SECURITY
-- ==============================================

ALTER TABLE channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE letters ENABLE ROW LEVEL SECURITY;

-- ==============================================
-- 5. CREATE RLS POLICIES
-- ==============================================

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

-- ==============================================
-- 6. CREATE FUNCTIONS AND TRIGGERS
-- ==============================================

-- Function for updated_at timestamps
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

-- ==============================================
-- 7. CREATE STORAGE POLICIES
-- ==============================================

-- Allow authenticated users to upload files
CREATE POLICY "Authenticated users can upload files" ON storage.objects
FOR INSERT WITH CHECK (
    bucket_id = 'documents' AND 
    auth.role() = 'authenticated'
);

-- Allow authenticated users to view files
CREATE POLICY "Authenticated users can view files" ON storage.objects
FOR SELECT USING (
    bucket_id = 'documents' AND 
    auth.role() = 'authenticated'
);

-- Allow users to update their own files
CREATE POLICY "Users can update their own files" ON storage.objects
FOR UPDATE USING (
    bucket_id = 'documents' AND 
    auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow users to delete their own files
CREATE POLICY "Users can delete their own files" ON storage.objects
FOR DELETE USING (
    bucket_id = 'documents' AND 
    auth.uid()::text = (storage.foldername(name))[1]
);

-- ==============================================
-- 8. SAMPLE DATA (Optional)
-- ==============================================

-- Insert sample channels (uncomment and modify as needed)
/*
INSERT INTO channels (client_id, name, description, channel_type, created_by) VALUES
(
    (SELECT user_id FROM user_profiles LIMIT 1),
    'Legal Documents',
    'Channel for all legal-related documents and correspondence',
    'legal',
    (SELECT id FROM auth.users LIMIT 1)
),
(
    (SELECT user_id FROM user_profiles LIMIT 1),
    'Financial Reports',
    'Channel for financial documents and reports',
    'financial',
    (SELECT id FROM auth.users LIMIT 1)
);
*/

-- ==============================================
-- 9. VERIFICATION QUERIES
-- ==============================================

-- Verify tables were created
