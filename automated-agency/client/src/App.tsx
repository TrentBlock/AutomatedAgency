import { useEffect, useState } from 'react';

interface Lead {
  id: string;
  businessName: string;
  websiteUrl: string | null;
  niche: string;
  status: string;
  aiDesignScore: number | null;
  aiFlawAnalysis: string | null;
  aiPitchHook: string | null;
}

function App() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [isProcessing, setIsProcessing] = useState(false); // Track if bot is running
  const [loading, setLoading] = useState(true);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);

  // Function to refresh the list
  const refreshLeads = () => {
    fetch('http://localhost:3000/api/leads')
      .then(res => res.json())
      .then(data => setLeads(data));
  };

  const handleAction = async (endpoint: string) => {
    setIsProcessing(true);
    try {
      const res = await fetch(`http://localhost:3000/api/${endpoint}`, { method: 'POST' });
      const data = await res.json();
      alert(data.message);
      refreshLeads();
    } catch (err) {
      alert(err);
    } finally {
      setIsProcessing(false);
    }
  };

  useEffect(() => {
    fetch('http://localhost:3000/api/leads')
      .then((res) => res.json())
      .then((data) => {
        setLeads(data);
        setLoading(false);
      })
      .catch((err) => console.error("Error fetching leads:", err));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-pulse flex flex-col items-center">
          <div className="h-12 w-12 bg-indigo-500 rounded-full mb-4"></div>
          <p className="text-slate-500 font-medium">Booting VibeCode Engine...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 selection:bg-indigo-100 selection:text-indigo-900">
      {/* Top Navigation / Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              VibeCode <span className="text-indigo-600">Agency</span>
            </h1>
            <p className="text-sm text-slate-500 font-medium mt-1">Automated Outbound Pipeline</p>
          </div>
          
          {/* Placeholder for the Action Buttons we will build next */}
          <div className="flex gap-3">
    <button 
      disabled={isProcessing}
      onClick={() => handleAction('run-crawler')}
      className={`px-4 py-2 border rounded-lg text-sm font-semibold transition-all ${
        isProcessing ? 'bg-gray-100 text-gray-400' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50 shadow-sm'
      }`}
    >
      {isProcessing ? 'Crawling...' : '1. Run Crawler'}
    </button>
    <button 
      disabled={isProcessing}
      onClick={() => handleAction('analyze-leads')}
      className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm ${
        isProcessing ? 'bg-indigo-300' : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-200'
      }`}
    >
      {isProcessing ? 'Analyzing...' : '2. Run AI Engine'}
    </button>
  </div>
        </div>
      </header>

      {/* Main Content Grid */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex justify-between items-end mb-6">
          <h2 className="text-lg font-bold text-slate-800">Qualified Targets <span className="text-slate-400 font-normal ml-2">({leads.length})</span></h2>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
          {leads.map((lead) => (
            <div 
              key={lead.id} 
              className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-md transition-shadow duration-300 flex flex-col sm:flex-row group"
            >
              
              {/* Left Side: Screenshot Viewport */}
              <div className="sm:w-2/5 h-64 sm:h-auto bg-slate-100 border-b sm:border-b-0 sm:border-r border-slate-200 relative overflow-hidden shrink-0">
                {lead.status === 'READY_TO_PITCH' || lead.status === 'ANALYZED' ? (
                  <img 
                  src={`http://localhost:3000/screenshots/${lead.id}-homepage.png`} 
                  alt={`Screenshot of ${lead.businessName}`}
                  onClick={() => setFullscreenImage(`http://localhost:3000/screenshots/${lead.id}-homepage.png`)}
                  className="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-105 cursor-pointer"
                  onError={(e) => { e.currentTarget.src = 'https://placehold.co/600x800/e2e8f0/64748b?text=Image+Unavailable'; }}
                />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 p-6 text-center">
                    <svg className="w-8 h-8 mb-2 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                    <span className="text-sm font-medium">Awaiting Crawler...</span>
                  </div>
                )}
                
                {/* Status Badges overlay on image */}
                <div className="absolute top-4 left-4 flex gap-2">
                  <span className="px-2.5 py-1 bg-slate-900/80 backdrop-blur-sm text-white text-xs font-bold uppercase tracking-wider rounded-md">
                    {lead.niche}
                  </span>
                  
                  {/* Real-time Pipeline Status */}
                  <span className={`px-2.5 py-1 backdrop-blur-sm text-xs font-bold uppercase tracking-wider rounded-md ${
                    lead.status === 'READY_TO_PITCH' ? 'bg-emerald-500/90 text-white' :
                    lead.status === 'REJECTED' ? 'bg-rose-500/90 text-white' :
                    'bg-slate-200/90 text-slate-700'
                  }`}>
                    {lead.status === 'ANALYZED' ? 'Analyzed' : lead.status.replace(/_/g, ' ')}
                  </span>
                </div>
              </div>

              {/* Right Side: Data & AI Analysis */}
              <div className="p-6 sm:w-3/5 flex flex-col justify-between">
                <div>
                  {/* Header Row */}
                  <div className="flex justify-between items-start mb-4 gap-4">
                    <div>
                      <h3 className="text-xl font-bold text-slate-900 leading-tight">{lead.businessName}</h3>
                      <a href={lead.websiteUrl || '#'} target="_blank" rel="noreferrer" className="text-indigo-600 hover:text-indigo-800 hover:underline text-sm font-medium flex items-center mt-1">
                        {lead.websiteUrl?.replace(/^https?:\/\//, '') || 'No Website Detected'}
                        {lead.websiteUrl && (
                          <svg className="w-3 h-3 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
                        )}
                      </a>
                    </div>
                    
                    {/* Score Ring */}
                    {lead.aiDesignScore && (
                      <div className={`flex flex-col items-center justify-center w-12 h-12 rounded-full border-4 shrink-0 ${
                        lead.aiDesignScore < 5 ? 'border-rose-100 bg-rose-50 text-rose-700' : 
                        lead.aiDesignScore < 8 ? 'border-amber-100 bg-amber-50 text-amber-700' : 
                        'border-emerald-100 bg-emerald-50 text-emerald-700'
                      }`}>
                        <span className="text-lg font-black leading-none">{lead.aiDesignScore}</span>
                      </div>
                    )}
                  </div>

                  {/* AI Flaw Analysis (Styled like a warning block) */}
                  {lead.aiFlawAnalysis && (
                    <div className="mt-5">
                      <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Technical Flaws Detected</h4>
                      <div className="bg-rose-50/50 border border-rose-100 rounded-xl p-3 text-sm text-slate-700 leading-relaxed">
                        <ul className="list-disc list-outside ml-4 space-y-1 marker:text-rose-400">
                          {/* Quick hack to make the bullet points from the AI render nicely */}
                          {lead.aiFlawAnalysis.split('\n').filter(line => line.trim().length > 0).map((line, i) => (
                            <li key={i}>{line.replace(/^[-*]\s*/, '')}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>

                {/* AI Pitch Hook (Styled like a copy-paste snippet) */}
                <div className="mt-5 pt-5 border-t border-slate-100">
                  <div className="flex justify-between items-center mb-2">
                    <h4 className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest">Generated Cold Pitch</h4>
                    <button 
                      onClick={() => navigator.clipboard.writeText(lead.aiPitchHook || '')}
                      className="text-xs text-slate-400 hover:text-indigo-600 font-medium flex items-center transition-colors"
                      title="Copy to clipboard"
                    >
                      Copy Pitch
                    </button>
                  </div>
                  <div className="bg-indigo-50/50 border border-indigo-100 text-indigo-900 p-4 rounded-xl text-sm font-medium italic relative">
                    <span className="absolute -top-2 -left-2 text-3xl text-indigo-200 select-none">"</span>
                    <p className="relative z-10">{lead.aiPitchHook || 'Run the AI Engine to generate a custom hook.'}</p>
                  </div>
                </div>

              </div>
            </div>
          ))}
        </div>
      </main>

      {/* Fullscreen Lightbox Modal */}
      {fullscreenImage && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/95 backdrop-blur-sm p-4 cursor-zoom-out"
          onClick={() => setFullscreenImage(null)}
        >
          <img 
            src={fullscreenImage} 
            alt="Fullscreen Preview" 
            className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
          />
          <button 
            className="absolute top-6 right-6 text-white bg-white/10 hover:bg-white/20 p-2 rounded-full backdrop-blur-md transition-colors"
            onClick={() => setFullscreenImage(null)}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
        </div>
      )}
    </div>
  );
}

export default App;