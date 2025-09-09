import React, { useState, useEffect } from 'react';
import { supabase } from '../SupabaseClient';
import './ClientManagement.css';

const ClientManagement = () => {
  const [clients, setClients] = useState([]);
  const [filteredClients, setFilteredClients] = useState([]);
  const [channels, setChannels] = useState([]);
  const [selectedClient, setSelectedClient] = useState(null);
  const [selectedChannel, setSelectedChannel] = useState(null);
  const [showAddChannel, setShowAddChannel] = useState(false);
  const [showUploadLetter, setShowUploadLetter] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [letters, setLetters] = useState([]);
  const [expandedChannels, setExpandedChannels] = useState(new Set());
  const [showAnalyzeModal, setShowAnalyzeModal] = useState(false);
  const [analyzeType, setAnalyzeType] = useState(null); // 'letter' or 'channel'
  const [analyzeTarget, setAnalyzeTarget] = useState(null); // the letter or channel being analyzed
  const [analysisResults, setAnalysisResults] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [maxRetries] = useState(3);

  const [newChannel, setNewChannel] = useState({
    name: '',
    description: '',
    channel_type: 'general'
  });

  const [uploadFile, setUploadFile] = useState(null);
  const [letterData, setLetterData] = useState({
    title: '',
    description: '',
    tags: []
  });

  useEffect(() => {
    fetchClients();
  }, []);

  useEffect(() => {
    if (selectedClient) {
      fetchChannels(selectedClient.user_id);
    }
  }, [selectedClient]);

  useEffect(() => {
    if (selectedChannel) {
      fetchLetters(selectedChannel.id);
    }
  }, [selectedChannel]);

  useEffect(() => {
    // Filter clients based on search term
    if (searchTerm.trim() === '') {
      setFilteredClients(clients);
    } else {
      const filtered = clients.filter(client => 
        client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        client.company_name.toLowerCase().includes(searchTerm.toLowerCase())
      );
      setFilteredClients(filtered);
    }
  }, [clients, searchTerm]);

  const fetchClients = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('user_profiles')
        .select('user_id, name, company_name')
        .order('name');

      if (error) throw error;
      setClients(data || []);
      setFilteredClients(data || []);
    } catch (err) {
      setError('Failed to fetch clients: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchChannels = async (clientId) => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('channels')
        .select('*')
        .eq('client_id', clientId)
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      setChannels(data || []);
    } catch (err) {
      setError('Failed to fetch channels: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchLetters = async (channelId) => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('letters')
        .select('*')
        .eq('channel_id', channelId)
        .order('upload_date', { ascending: false });

      if (error) throw error;
      setLetters(data || []);
    } catch (err) {
      setError('Failed to fetch letters: ' + err.message);
    } finally {
      setLoading(false);
    }
  };



  const handleAddChannel = async (e) => {
    e.preventDefault();
    
    if (!selectedClient) {
      setError('Please select a client first');
      return;
    }
    
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        setError('You must be logged in to create channels');
        return;
      }
      
      const { data, error } = await supabase
        .from('channels')
        .insert([{
          ...newChannel,
          client_id: selectedClient.user_id,
          created_by: user.id
        }])
        .select();

      if (error) throw error;
      
      setChannels([...channels, data[0]]);
      setNewChannel({ name: '', description: '', channel_type: 'general' });
      setShowAddChannel(false);
      setError('');
    } catch (err) {
      setError('Failed to add channel: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e) => {
    e.preventDefault();
    
    if (!selectedClient) {
      setError('Please select a client first');
      return;
    }
    
    if (!selectedChannel) {
      setError('Please select a channel first');
      return;
    }
    
    if (!uploadFile) {
      setError('Please select a file to upload');
      return;
    }

    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        setError('You must be logged in to upload files');
        return;
      }

      // Upload file to Supabase Storage
      const fileExt = uploadFile.name.split('.').pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `letters/${selectedClient.user_id}/${selectedChannel.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, uploadFile);

      if (uploadError) throw uploadError;

      // Save letter record to database
      const { data, error } = await supabase
        .from('letters')
        .insert([{
          client_id: selectedClient.user_id,
          channel_id: selectedChannel.id,
          title: letterData.title,
          description: letterData.description,
          file_path: filePath,
          file_name: uploadFile.name,
          file_size: uploadFile.size,
          file_type: uploadFile.type,
          uploaded_by: user.id,
          tags: letterData.tags
        }])
        .select();

      if (error) throw error;

      setUploadFile(null);
      setLetterData({ title: '', description: '', tags: [] });
      setShowUploadLetter(false);
      setError('');
      
      // Refresh letters list
      await fetchLetters(selectedChannel.id);
      
      alert('Letter uploaded successfully!');
    } catch (err) {
      setError('Failed to upload letter: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTagInput = (e) => {
    const value = e.target.value;
    const tags = value.split(',').map(tag => tag.trim()).filter(tag => tag);
    setLetterData({ ...letterData, tags });
  };

  const getFileDownloadUrl = async (filePath) => {
    try {
      const { data } = await supabase.storage
        .from('documents')
        .createSignedUrl(filePath, 3600); // 1 hour expiry
      return data?.signedUrl;
    } catch (err) {
      console.error('Error getting download URL:', err);
      return null;
    }
  };

  const handleDownloadFile = async (letter) => {
    try {
      const downloadUrl = await getFileDownloadUrl(letter.file_path);
      if (downloadUrl) {
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = letter.file_name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        setError('Failed to generate download link');
      }
    } catch (err) {
      setError('Failed to download file: ' + err.message);
    }
  };

  const toggleChannelExpansion = async (channelId) => {
    const newExpandedChannels = new Set(expandedChannels);
    
    if (newExpandedChannels.has(channelId)) {
      newExpandedChannels.delete(channelId);
    } else {
      newExpandedChannels.add(channelId);
      // Fetch letters for this channel if not already loaded
      await fetchLetters(channelId);
    }
    
    setExpandedChannels(newExpandedChannels);
  };

  const handleAnalyzeLetter = async (letter) => {
    setAnalyzeType('letter');
    setAnalyzeTarget(letter);
    setAnalysisResults(null);
    setRetryCount(0);
    setShowAnalyzeModal(true);
    await analyzeSingleDocument(letter);
  };

  const handleAnalyzeChannel = async (channel) => {
    setAnalyzeType('channel');
    setAnalyzeTarget(channel);
    setAnalysisResults(null);
    setRetryCount(0);
    setShowAnalyzeModal(true);
    await analyzeChannelDocuments(channel);
  };

  const retryAnalysis = async () => {
    if (retryCount < maxRetries) {
      setRetryCount(prev => prev + 1);
      setError('');
      
      if (analyzeType === 'letter' && analyzeTarget) {
        await analyzeSingleDocument(analyzeTarget);
      } else if (analyzeType === 'channel' && analyzeTarget) {
        await analyzeChannelDocuments(analyzeTarget);
      }
    }
  };

  const analyzeSingleDocument = async (letter) => {
    try {
      setAnalyzing(true);
      setError('');

      console.log('Starting analysis for letter:', letter.file_name);

      // Get the file from Supabase Storage
      const { data: fileData, error: downloadError } = await supabase.storage
        .from('documents')
        .download(letter.file_path);

      if (downloadError) {
        console.error('Supabase download error:', downloadError);
        throw new Error(`Failed to download file: ${downloadError.message}`);
      }

      if (!fileData) {
        throw new Error('No file data received from storage');
      }

      // Create FormData for API call
      const formData = new FormData();
      formData.append('file', fileData, letter.file_name);

      console.log('Sending request to analysis API...');

      // Call the analysis API with timeout and better error handling
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

      const response = await fetch('https://inbox-backend-cf4n.onrender.com/analyze', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
        headers: {
          'Accept': 'application/json, text/plain, */*',
        }
      });

      clearTimeout(timeoutId);

      console.log('API Response status:', response.status);
      console.log('API Response headers:', Object.fromEntries(response.headers.entries()));

      if (!response.ok) {
        let errorMessage = `Analysis failed with status ${response.status}: ${response.statusText}`;
        
        try {
          const errorText = await response.text();
          console.error('API Error response:', errorText);
          if (errorText) {
            errorMessage += ` - ${errorText}`;
          }
        } catch (textError) {
          console.error('Could not read error response:', textError);
        }
        
        throw new Error(errorMessage);
      }

      const analysisData = await response.text();
      console.log('Analysis completed successfully');
      
      setAnalysisResults({
        type: 'single',
        data: analysisData,
        letter: letter
      });

    } catch (err) {
      let errorMessage = 'Failed to analyze document';
      
      if (err.name === 'AbortError') {
        errorMessage = 'Analysis timed out. Please try again.';
      } else if (err.message.includes('Failed to download file')) {
        errorMessage = err.message;
      } else if (err.message.includes('Analysis failed with status')) {
        errorMessage = err.message;
      } else {
        errorMessage += ': ' + err.message;
      }
      
      // Add retry information
      if (retryCount < maxRetries) {
        errorMessage += ` (Retry ${retryCount + 1}/${maxRetries} available)`;
      } else {
        errorMessage += ' (No more retries available)';
      }
      
      setError(errorMessage);
      console.error('Analysis error:', err);
    } finally {
      setAnalyzing(false);
    }
  };

  const analyzeChannelDocuments = async (channel) => {
    try {
      setAnalyzing(true);
      setError('');

      console.log('Starting consolidated analysis for channel:', channel.name);

      // Get all letters for this channel
      const { data: channelLetters, error: lettersError } = await supabase
        .from('letters')
        .select('*')
        .eq('channel_id', channel.id)
        .order('upload_date', { ascending: false });

      if (lettersError) {
        console.error('Database error:', lettersError);
        throw new Error(`Failed to fetch channel letters: ${lettersError.message}`);
      }

      if (!channelLetters || channelLetters.length === 0) {
        setError('No documents found in this channel to analyze');
        return;
      }

      console.log(`Found ${channelLetters.length} documents to analyze`);

      // Download all files and create FormData
      const formData = new FormData();
      const filePromises = channelLetters.map(async (letter) => {
        const { data: fileData, error: downloadError } = await supabase.storage
          .from('documents')
          .download(letter.file_path);
        
        if (downloadError) {
          console.error(`Download error for ${letter.file_name}:`, downloadError);
          throw new Error(`Failed to download ${letter.file_name}: ${downloadError.message}`);
        }
        return { file: fileData, name: letter.file_name };
      });

      const files = await Promise.all(filePromises);
      files.forEach(({ file, name }) => {
        formData.append('files', file, name);
      });

      console.log('Sending consolidated analysis request...');

      // Call the consolidated analysis API with timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout for multiple files

      const response = await fetch('https://inbox-backend-cf4n.onrender.com/analyze-consolidated', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
        headers: {
          'Accept': 'application/json, text/plain, */*',
        }
      });

      clearTimeout(timeoutId);

      console.log('Consolidated API Response status:', response.status);

      if (!response.ok) {
        let errorMessage = `Consolidated analysis failed with status ${response.status}: ${response.statusText}`;
        
        try {
          const errorText = await response.text();
          console.error('API Error response:', errorText);
          if (errorText) {
            errorMessage += ` - ${errorText}`;
          }
        } catch (textError) {
          console.error('Could not read error response:', textError);
        }
        
        throw new Error(errorMessage);
      }

      const analysisData = await response.text();
      console.log('Consolidated analysis completed successfully');
      
      setAnalysisResults({
        type: 'consolidated',
        data: analysisData,
        channel: channel,
        letterCount: channelLetters.length
      });

    } catch (err) {
      let errorMessage = 'Failed to analyze channel documents';
      
      if (err.name === 'AbortError') {
        errorMessage = 'Consolidated analysis timed out. Please try again.';
      } else if (err.message.includes('Failed to fetch channel letters')) {
        errorMessage = err.message;
      } else if (err.message.includes('Failed to download')) {
        errorMessage = err.message;
      } else if (err.message.includes('Consolidated analysis failed with status')) {
        errorMessage = err.message;
      } else {
        errorMessage += ': ' + err.message;
      }
      
      // Add retry information
      if (retryCount < maxRetries) {
        errorMessage += ` (Retry ${retryCount + 1}/${maxRetries} available)`;
      } else {
        errorMessage += ' (No more retries available)';
      }
      
      setError(errorMessage);
      console.error('Consolidated analysis error:', err);
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="client-management">
      <div className="management-header">
        <h2>Client & Channel Management</h2>
        <div className="header-actions">
          <div className="search-container">
            <div className="search-input-wrapper">
              <svg className="search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8"/>
                <path d="M21 21l-4.35-4.35"/>
              </svg>
              <input
                type="text"
                placeholder="Search clients by name or company..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="search-input"
              />
              {searchTerm && (
                <button
                  className="clear-search"
                  onClick={() => setSearchTerm('')}
                >
                  ×
                </button>
              )}
            </div>
          </div>
          <p className="header-info">Select a client from user profiles to manage channels and upload letters</p>
        </div>
      </div>

      {error && (
        <div className="error-message">
          <div className="error-content">
            <span>{error}</span>
            {retryCount < maxRetries && (analyzeType === 'letter' || analyzeType === 'channel') && (
              <button 
                className="retry-button" 
                onClick={retryAnalysis}
                disabled={analyzing}
              >
                {analyzing ? 'Retrying...' : 'Retry Analysis'}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="management-content">
        <div className="content-layout">
          {/* Left Sidebar - Client Selection */}
          <div className="client-sidebar">
            <div className="sidebar-header">
              <h3>Clients</h3>
              <div className="client-count">
                {filteredClients.length} client{filteredClients.length !== 1 ? 's' : ''}
                {searchTerm && ` found`}
              </div>
            </div>
            
            <div className="client-list">
              {filteredClients.length > 0 ? (
                filteredClients.map(client => (
                  <div 
                    key={client.user_id}
                    className={`client-item ${selectedClient?.user_id === client.user_id ? 'selected' : ''}`}
                    onClick={() => setSelectedClient(client)}
                  >
                    <div className="client-avatar">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                        <circle cx="12" cy="7" r="4"/>
                      </svg>
                    </div>
                    <div className="client-details">
                      <h4>{client.name}</h4>
                      <p className="company-name">{client.company_name}</p>
                    </div>
                    {selectedClient?.user_id === client.user_id && (
                      <div className="selected-indicator">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <polyline points="20,6 9,17 4,12"/>
                        </svg>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="no-results">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="8"/>
                    <path d="M21 21l-4.35-4.35"/>
                  </svg>
                  <p>
                    {searchTerm 
                      ? `No clients match "${searchTerm}"`
                      : 'No clients available'
                    }
                  </p>
                  {searchTerm && (
                    <button 
                      className="btn btn-small"
                      onClick={() => setSearchTerm('')}
                    >
                      Clear Search
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Content - Channel Management */}
          <div className="channel-content">
            {selectedClient ? (
              <div className="channel-management">
                <div className="channel-header">
                  <div className="selected-client-info">
                    <h3>{selectedClient.name}</h3>
                    <p className="company-name">{selectedClient.company_name}</p>
                  </div>
                  <button 
                    className="btn btn-primary"
                    onClick={() => setShowAddChannel(true)}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="12" y1="5" x2="12" y2="19"/>
                      <line x1="5" y1="12" x2="19" y2="12"/>
                    </svg>
                    Add Channel
                  </button>
                </div>
                
                {channels.length > 0 ? (
                  <div className="channels-container">
                    <div className="channels-table-container">
                      <table className="channels-table">
                        <thead>
                          <tr>
                            <th>Channel Name</th>
                            <th>Type</th>
                            <th>Description</th>
                            <th>Created</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {channels.map(channel => (
                            <React.Fragment key={channel.id}>
                              <tr 
                                className={`channel-row ${selectedChannel?.id === channel.id ? 'selected' : ''}`}
                                onClick={() => setSelectedChannel(channel)}
                              >
                                <td>
                                  <div className="channel-name">
                                    <button 
                                      className="dropdown-toggle"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleChannelExpansion(channel.id);
                                      }}
                                    >
                                      <svg 
                                        className={`dropdown-arrow ${expandedChannels.has(channel.id) ? 'expanded' : ''}`}
                                        width="16" 
                                        height="16" 
                                        viewBox="0 0 24 24" 
                                        fill="none" 
                                        stroke="currentColor" 
                                        strokeWidth="2"
                                      >
                                        <polyline points="6,9 12,15 18,9"/>
                                      </svg>
                                    </button>
                                    <strong>{channel.name}</strong>
                                  </div>
                                </td>
                                <td>
                                  <span className="channel-type-badge">{channel.channel_type}</span>
                                </td>
                                <td>
                                  <div className="channel-description">
                                    {channel.description || 'No description'}
                                  </div>
                                </td>
                                <td>
                                  <div className="channel-date">
                                    {new Date(channel.created_at).toLocaleDateString()}
                                  </div>
                                </td>
                                <td>
                                  <div className="channel-actions">
                                    <button 
                                      className="btn btn-small btn-secondary"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleAnalyzeChannel(channel);
                                      }}
                                      style={{ marginRight: '8px' }}
                                    >
                                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M9 19c-5 0-6-3-6-3s1-3 6-3 6 3 6 3-1 3-6 3z"/>
                                        <path d="M15 5a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6z"/>
                                        <path d="M9 9h6"/>
                                        <path d="M9 13h6"/>
                                      </svg>
                                      Analyze
                                    </button>
                                    <button 
                                      className="btn btn-small btn-primary"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedChannel(channel);
                                        setShowUploadLetter(true);
                                      }}
                                    >
                                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M12 5v14m7-7H5"/>
                                      </svg>
                                      Upload
                                    </button>
                                  </div>
                                </td>
                              </tr>
                              {expandedChannels.has(channel.id) && (
                                <tr className="channel-letters-row">
                                  <td colSpan="5">
                                    <div className="channel-letters-container">
                                      <div className="letters-header">
                                        <h4>Letters in {channel.name}</h4>
                                        <span className="letters-count">{letters.length} letter{letters.length !== 1 ? 's' : ''}</span>
                                      </div>
                                      {letters.length > 0 ? (
                                        <div className="letters-list-inline">
                                          {letters.map(letter => (
                                            <div key={letter.id} className="letter-item-inline">
                                              <div className="letter-icon-small">
                                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                                  <polyline points="14,2 14,8 20,8"/>
                                                  <line x1="16" y1="13" x2="8" y2="13"/>
                                                  <line x1="16" y1="17" x2="8" y2="17"/>
                                                </svg>
                                              </div>
                                              <div className="letter-details-inline">
                                                <h5>{letter.title}</h5>
                                                <p className="letter-description-small">{letter.description || 'No description'}</p>
                                                <div className="letter-meta-small">
                                                  <span className="file-name-small">{letter.file_name}</span>
                                                  <span>{(letter.file_size / 1024 / 1024).toFixed(2)} MB</span>
                                                  <span>{new Date(letter.upload_date).toLocaleDateString()}</span>
                                                </div>
                                                {letter.tags && letter.tags.length > 0 && (
                                                  <div className="letter-tags-small">
                                                    {letter.tags.map((tag, index) => (
                                                      <span key={index} className="tag-small">{tag}</span>
                                                    ))}
                                                  </div>
                                                )}
                                              </div>
                                              <div className="letter-actions-inline">
                                                <button 
                                                  className="btn btn-small btn-secondary"
                                                  onClick={() => handleAnalyzeLetter(letter)}
                                                  style={{ marginRight: '8px' }}
                                                >
                                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                    <path d="M9 19c-5 0-6-3-6-3s1-3 6-3 6 3 6 3-1 3-6 3z"/>
                                                    <path d="M15 5a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6z"/>
                                                    <path d="M9 9h6"/>
                                                    <path d="M9 13h6"/>
                                                  </svg>
                                                  Analyze
                                                </button>
                                                <button 
                                                  className="btn btn-small btn-primary"
                                                  onClick={() => handleDownloadFile(letter)}
                                                >
                                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                                                    <polyline points="7,10 12,15 17,10"/>
                                                    <line x1="12" y1="15" x2="12" y2="3"/>
                                                  </svg>
                                                  Download
                                                </button>
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <div className="no-letters-inline">
                                          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                            <polyline points="14,2 14,8 20,8"/>
                                            <line x1="16" y1="13" x2="8" y2="13"/>
                                            <line x1="16" y1="17" x2="8" y2="17"/>
                                          </svg>
                                          <p>No letters uploaded yet</p>
                                          <button 
                                            className="btn btn-small btn-primary"
                                            onClick={() => {
                                              setSelectedChannel(channel);
                                              setShowUploadLetter(true);
                                            }}
                                          >
                                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                              <path d="M12 5v14m7-7H5"/>
                                            </svg>
                                            Upload First Letter
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="no-channels">
                    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                      <polyline points="14,2 14,8 20,8"/>
                      <line x1="16" y1="13" x2="8" y2="13"/>
                      <line x1="16" y1="17" x2="8" y2="17"/>
                    </svg>
                    <h4>No channels created yet</h4>
                    <p>Create your first channel to start organizing letters for {selectedClient.name}</p>
                    <button 
                      className="btn btn-primary"
                      onClick={() => setShowAddChannel(true)}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <line x1="5" y1="12" x2="19" y2="12"/>
                      </svg>
                      Create First Channel
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="no-client-selected">
                <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                  <circle cx="12" cy="7" r="4"/>
                </svg>
                <h3>Select a Client</h3>
                <p>Choose a client from the sidebar to manage their channels and upload letters</p>
              </div>
            )}
          </div>
        </div>
      </div>



             {/* Add Channel Modal */}
       {showAddChannel && selectedClient && (
         <div className="modal-overlay">
           <div className="modal">
             <div className="modal-header">
               <h3>Add New Channel</h3>
               <button 
                 className="close-btn"
                 onClick={() => setShowAddChannel(false)}
               >
                 ×
               </button>
             </div>
             
             <div className="upload-info">
               <div className="upload-client-info">
                 <div className="info-item">
                   <label>Client:</label>
                   <span>{selectedClient.name} ({selectedClient.company_name})</span>
                 </div>
               </div>
             </div>
             
             <form onSubmit={handleAddChannel} className="modal-form">
              <div className="form-group">
                <label>Channel Name *</label>
                <input
                  type="text"
                  value={newChannel.name}
                  onChange={(e) => setNewChannel({...newChannel, name: e.target.value})}
                  required
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  value={newChannel.description}
                  onChange={(e) => setNewChannel({...newChannel, description: e.target.value})}
                  rows="3"
                />
              </div>
              <div className="form-group">
                <label>Channel Type</label>
                <select
                  value={newChannel.channel_type}
                  onChange={(e) => setNewChannel({...newChannel, channel_type: e.target.value})}
                >
                  <option value="general">General</option>
                  <option value="legal">Legal</option>
                  <option value="financial">Financial</option>
                  <option value="tax">Tax</option>
                  <option value="compliance">Compliance</option>
                </select>
              </div>
              <div className="modal-actions">
                <button type="button" onClick={() => setShowAddChannel(false)}>
                  Cancel
                </button>
                <button type="submit" disabled={loading}>
                  {loading ? 'Adding...' : 'Add Channel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

             {/* Upload Letter Modal */}
       {showUploadLetter && selectedClient && selectedChannel && (
         <div className="modal-overlay">
           <div className="modal upload-modal">
             <div className="modal-header">
               <h3>Upload Letter</h3>
               <button 
                 className="close-btn"
                 onClick={() => setShowUploadLetter(false)}
               >
                 ×
               </button>
             </div>
             
             <div className="upload-info">
               <div className="upload-client-info">
                 <div className="info-item">
                   <label>Client:</label>
                   <span>{selectedClient.name} ({selectedClient.company_name})</span>
                 </div>
                 <div className="info-item">
                   <label>Channel:</label>
                   <span>{selectedChannel.name} ({selectedChannel.channel_type})</span>
                 </div>
               </div>
             </div>
             
             <form onSubmit={handleFileUpload} className="modal-form">
              <div className="form-group">
                <label>Title *</label>
                <input
                  type="text"
                  value={letterData.title}
                  onChange={(e) => setLetterData({...letterData, title: e.target.value})}
                  required
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  value={letterData.description}
                  onChange={(e) => setLetterData({...letterData, description: e.target.value})}
                  rows="3"
                />
              </div>
              <div className="form-group">
                <label>Tags (comma-separated)</label>
                <input
                  type="text"
                  placeholder="urgent, legal, tax"
                  onChange={handleTagInput}
                />
              </div>
              <div className="form-group">
                <label>File *</label>
                <input
                  type="file"
                  onChange={(e) => setUploadFile(e.target.files[0])}
                  accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"
                  required
                />
                {uploadFile && (
                  <p className="file-info">
                    Selected: {uploadFile.name} ({(uploadFile.size / 1024 / 1024).toFixed(2)} MB)
                  </p>
                )}
              </div>
              <div className="modal-actions">
                <button type="button" onClick={() => setShowUploadLetter(false)}>
                  Cancel
                </button>
                <button type="submit" disabled={loading || !uploadFile}>
                  {loading ? 'Uploading...' : 'Upload Letter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Analyze Modal */}
      {showAnalyzeModal && analyzeTarget && (
        <div className="modal-overlay">
          <div className="modal analyze-modal">
            <div className="modal-header">
              <h3>
                {analyzeType === 'letter' ? 'Analyze Letter' : 'Analyze Channel'}
              </h3>
              <button 
                className="close-btn"
                onClick={() => setShowAnalyzeModal(false)}
              >
                ×
              </button>
            </div>
            
            <div className="analyze-content">
              {analyzing ? (
                <div className="analysis-loading">
                  <div className="loading-spinner"></div>
                  <h4>Analyzing {analyzeType === 'letter' ? 'Document' : 'Channel'}...</h4>
                  <p>Please wait while we process your {analyzeType === 'letter' ? 'document' : 'documents'}</p>
                </div>
              ) : analysisResults ? (
                <div className="api-analysis-results">
                  <div className="analysis-header">
                    <h4>
                      {analyzeType === 'letter' ? analyzeTarget.title : analyzeTarget.name}
                    </h4>
                    <div className="analysis-meta">
                      {analyzeType === 'letter' ? (
                        <>
                          <span className="file-type">{analyzeTarget.file_type}</span>
                          <span className="file-size">{(analyzeTarget.file_size / 1024 / 1024).toFixed(2)} MB</span>
                        </>
                      ) : (
                        <>
                          <span className="channel-type">{analyzeTarget.channel_type}</span>
                          <span className="letter-count">{analysisResults.letterCount} letters analyzed</span>
                        </>
                      )}
                    </div>
                  </div>
                  
                  <div className="analysis-sections">
                    <div className="analysis-section">
                      <h5>AI Analysis Results</h5>
                      <div className="analysis-text">
                        <pre className="analysis-output">{analysisResults.data}</pre>
                      </div>
                    </div>

                    <div className="analysis-section">
                      <h5>Document Information</h5>
                      {analyzeType === 'letter' ? (
                        <div className="analysis-item">
                          <span className="label">Document Type:</span>
                          <span className="value">{analyzeTarget.file_type.split('/')[1]?.toUpperCase() || 'Unknown'}</span>
                        </div>
                      ) : (
                        <div className="analysis-item">
                          <span className="label">Channel Type:</span>
                          <span className="value">{analyzeTarget.channel_type}</span>
                        </div>
                      )}
                      <div className="analysis-item">
                        <span className="label">Analysis Type:</span>
                        <span className="value">{analysisResults.type === 'single' ? 'Single Document' : 'Consolidated Analysis'}</span>
                      </div>
                      <div className="analysis-item">
                        <span className="label">Analysis Date:</span>
                        <span className="value">{new Date().toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="analysis-placeholder">
                  <div className="placeholder-icon">🔍</div>
                  <h4>Analysis Ready</h4>
                  <p>Click analyze to get AI-powered insights about your {analyzeType === 'letter' ? 'document' : 'channel'}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default ClientManagement;
