# Database Setup Instructions

## Overview
This document provides instructions for setting up the database schema for the client and channel management system.

## Prerequisites
- Supabase project set up
- Admin access to your Supabase dashboard

## Database Schema Setup

### Step 1: Run the Database Schema
1. Open your Supabase dashboard
2. Go to the SQL Editor
3. Copy and paste the contents of `database_schema.sql`
4. Execute the script

### Step 2: Create Storage Bucket
1. Go to Storage in your Supabase dashboard
2. Create a new bucket named `documents`
3. Set the bucket to public (if you want public access) or configure RLS policies

### Step 3: Configure Storage Policies (Optional)
If you want to restrict access to uploaded files, add these RLS policies:

```sql
-- Allow authenticated users to upload files
CREATE POLICY "Authenticated users can upload files" ON storage.objects
FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Allow authenticated users to view files
CREATE POLICY "Authenticated users can view files" ON storage.objects
FOR SELECT USING (auth.role() = 'authenticated');

-- Allow users to delete their own files
CREATE POLICY "Users can delete their own files" ON storage.objects
FOR DELETE USING (auth.uid()::text = (storage.foldername(name))[1]);
```

## Tables Created

### 1. `user_profiles` Table (Assumed to exist)
- Stores client information
- Required fields: userid (primary key), name, companyname
- This table should already exist in your system

### 2. `channels` Table
- Stores communication channels for each client
- Fields: id, client_id (references user_profiles.userid), name, description, channel_type, created_at, updated_at, created_by, is_active

### 3. `letters` Table
- Stores uploaded letters/documents
- Fields: id, client_id (references user_profiles.userid), channel_id, title, description, file_path, file_name, file_size, file_type, upload_date, uploaded_by, status, metadata, tags

## Client Data Source
Clients are fetched from the existing `user_profiles` table. Make sure this table contains:
- `userid` (UUID, primary key)
- `name` (VARCHAR)
- `companyname` (VARCHAR)

## Features Enabled

### Client Management
- ✅ View all clients from user_profiles table
- ✅ Client selection interface
- ✅ Display client name and company name

### Channel Management
- ✅ Create channels for clients
- ✅ Channel types: general, legal, financial, tax, compliance
- ✅ Channel selection interface

### Document Upload
- ✅ Upload letters to specific channels
- ✅ File metadata tracking
- ✅ Tagging system
- ✅ File size and type validation

### Security
- ✅ Row Level Security (RLS) enabled
- ✅ User-based access control
- ✅ Secure file storage

## Usage

1. **Select Clients**: Choose a client from the user_profiles table (displayed as cards)
2. **Create Channels**: Select a client and click "Add Channel" to create communication channels
3. **Upload Letters**: Select a client and channel, then click "Upload Letter" to upload documents

## File Storage Structure
Files are stored in the following structure:
```
documents/
├── {userid}/
│   └── {channel_id}/
│       └── {timestamp}.{extension}
```

## Troubleshooting

### Common Issues
1. **Storage bucket not found**: Make sure you've created the `documents` bucket in Storage
2. **Permission denied**: Check that RLS policies are correctly configured
3. **File upload fails**: Verify the file size is within limits and file type is allowed

### File Size Limits
- Default Supabase limit: 50MB per file
- Supported formats: PDF, DOC, DOCX, TXT, JPG, JPEG, PNG

## Next Steps
After setting up the database:
1. Test the client management functionality
2. Create some sample channels
3. Upload test documents
4. Verify file access and organization
