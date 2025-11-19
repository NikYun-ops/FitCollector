import React, { useState, useCallback } from 'react';
import { AppPhase, MannequinState, LoadingState, AnalysisResult, WardrobeLayer, WardrobeConfig } from './types';
import { analyzeUserPhoto, generateMannequinBase, applyClothing } from './services/geminiService';
import { Button, Loader, Card, Badge } from './components/UIComponents';

// Icons
const UploadIcon = () => <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>;
const MagicIcon = () => <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>;
const RefreshIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>;
const CameraIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>;

const defaultLayer = (id: string, name: string): WardrobeLayer => ({
  id, name, description: '', referenceImage: null
});

const App: React.FC = () => {
  const [phase, setPhase] = useState<AppPhase>(AppPhase.UPLOAD);
  const [loading, setLoading] = useState<LoadingState>({ isLoading: false, message: '' });
  const [error, setError] = useState<string | null>(null);
  
  const [state, setState] = useState<MannequinState>({
    originalImage: null,
    analysis: null,
    baseMannequinUrl: null,
    currentOutfitUrl: null,
    wardrobe: {
      headwear: defaultLayer('head', 'Headwear'),
      topInner: defaultLayer('top', 'Top (Shirt/Dress)'),
      outerwear: defaultLayer('outer', 'Outerwear (Jacket)'),
      bottoms: defaultLayer('bottom', 'Bottoms (Pants/Skirt)'),
      footwear: defaultLayer('shoes', 'Footwear'),
      accessories: defaultLayer('accessories', 'Accessories (Bag/Backpack)')
    }
  });

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setState(prev => ({ ...prev, originalImage: base64 }));
        startAnalysis(base64);
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const startAnalysis = async (image: string) => {
    setPhase(AppPhase.ANALYSIS);
    setLoading({ isLoading: true, message: 'Analyzing physical attributes...' });
    setError(null);

    try {
      const analysis = await analyzeUserPhoto(image);
      setState(prev => ({ ...prev, analysis }));
      
      setLoading({ isLoading: true, message: 'Creating your digital twin...' });
      setPhase(AppPhase.GENERATING_BASE);
      
      const mannequin = await generateMannequinBase(image, analysis);
      
      setState(prev => ({ 
        ...prev, 
        baseMannequinUrl: mannequin,
        currentOutfitUrl: mannequin // Initially wearing the bodysuit
      }));
      
      setPhase(AppPhase.EDITOR);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to create mannequin. Try a clearer photo.');
      setPhase(AppPhase.UPLOAD);
    } finally {
      setLoading({ isLoading: false, message: '' });
    }
  };

  const updateLayer = (key: keyof WardrobeConfig, field: keyof WardrobeLayer, value: any) => {
    setState(prev => ({
      ...prev,
      wardrobe: {
        ...prev.wardrobe,
        [key]: {
          ...prev.wardrobe[key],
          [field]: value
        }
      }
    }));
  };

  const handleRefImageUpload = (key: keyof WardrobeConfig, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        updateLayer(key, 'referenceImage', reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleTryOn = async () => {
    if (!state.baseMannequinUrl) return;
    
    // Validation: Check Mandatory Layers (Top & Bottoms)
    // A layer is valid if it has a description OR a reference image
    const { topInner, bottoms } = state.wardrobe;
    
    const hasContent = (layer: WardrobeLayer) => 
      layer.description.trim().length > 0 || layer.referenceImage !== null;

    if (!hasContent(topInner) || !hasContent(bottoms)) {
      setError("Please describe OR upload an image for MANDATORY layers: Top and Bottoms.");
      return;
    }

    setLoading({ isLoading: true, message: 'Tailoring your new outfit...' });
    setError(null);
    
    try {
      const newLook = await applyClothing(state.baseMannequinUrl, state.wardrobe, state.originalImage);
      setState(prev => ({ ...prev, currentOutfitUrl: newLook }));
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Failed to generate outfit.");
    } finally {
      setLoading({ isLoading: false, message: '' });
    }
  };

  const reset = () => {
    setPhase(AppPhase.UPLOAD);
    setState({
      originalImage: null,
      analysis: null,
      baseMannequinUrl: null,
      currentOutfitUrl: null,
      wardrobe: {
        headwear: defaultLayer('head', 'Headwear'),
        topInner: defaultLayer('top', 'Top (Shirt/Dress)'),
        outerwear: defaultLayer('outer', 'Outerwear (Jacket)'),
        bottoms: defaultLayer('bottom', 'Bottoms (Pants/Skirt)'),
        footwear: defaultLayer('shoes', 'Footwear'),
        accessories: defaultLayer('accessories', 'Accessories (Bag/Backpack)')
      }
    });
    setError(null);
  };

  const LayerInput = ({ layerKey, label, required = false }: { layerKey: keyof WardrobeConfig, label: string, required?: boolean }) => {
    const layer = state.wardrobe[layerKey];
    // If image exists, text is optional even if layer is mandatory
    const isTextRequired = required && !layer.referenceImage;
    
    let placeholder = "Describe (Optional)...";
    if (required) placeholder = "Describe (Mandatory)...";
    if (layer.referenceImage) placeholder = "(Optional) Add details...";

    return (
      <div className="bg-neutral-900/50 border border-neutral-800 p-4 rounded-sm space-y-3 hover:border-neutral-600 transition-colors group">
        <div className="flex justify-between items-center">
          <label className="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-2">
            {label}
            {required && <span className="text-[10px] text-red-400 bg-red-900/20 px-1 rounded">*Required</span>}
          </label>
          {layer.referenceImage && <Badge>Image Linked</Badge>}
        </div>
        <div className="flex gap-3">
          <input 
            type="text" 
            value={layer.description}
            onChange={(e) => updateLayer(layerKey, 'description', e.target.value)}
            placeholder={placeholder}
            className={`flex-1 bg-black border border-neutral-800 rounded-sm px-3 py-2 text-sm text-white placeholder-neutral-600 focus:border-white outline-none transition-colors ${layer.referenceImage ? 'opacity-60 focus:opacity-100' : ''}`}
          />
          <label className={`cursor-pointer bg-black border border-neutral-800 hover:bg-neutral-800 text-neutral-500 w-10 h-10 flex items-center justify-center rounded-sm transition-colors relative ${layer.referenceImage ? 'border-white/50' : ''}`} title="Upload Reference Image">
            {layer.referenceImage ? (
               <div className="relative w-full h-full">
                 <img src={layer.referenceImage} className="w-full h-full object-cover rounded-sm opacity-50" alt="ref" />
                 <div className="absolute inset-0 flex items-center justify-center text-white font-bold">✓</div>
               </div>
            ) : <CameraIcon />}
            <input type="file" className="hidden" accept="image/*" onChange={(e) => handleRefImageUpload(layerKey, e)} />
          </label>
          {layer.referenceImage && (
             <button onClick={() => updateLayer(layerKey, 'referenceImage', null)} className="text-xs text-neutral-500 hover:text-white">✕</button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-black text-white p-4 md:p-8 font-sans selection:bg-white selection:text-black">
      <header className="max-w-7xl mx-auto mb-10 flex justify-between items-center border-b border-neutral-900 pb-6">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-white text-black flex items-center justify-center rounded-sm">
            <MagicIcon />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tighter uppercase">NeuralFit</h1>
            <p className="text-[10px] text-neutral-500 font-bold tracking-[0.2em] uppercase">Virtual Wardrobe AI</p>
          </div>
        </div>
        {phase !== AppPhase.UPLOAD && (
          <Button variant="secondary" onClick={reset} className="text-xs py-2 px-4">
            New Model
          </Button>
        )}
      </header>

      <main className="max-w-7xl mx-auto">
        {/* Error Display */}
        {error && (
           <div className="mb-6 p-4 bg-red-900/10 border border-red-900 rounded-sm text-red-400 text-sm flex items-center gap-2 animate-fade-in">
             <span className="font-bold uppercase">Error:</span> {error}
           </div>
        )}

        {/* Phase 1: Upload */}
        {phase === AppPhase.UPLOAD && (
          <div className="flex flex-col items-center justify-center min-h-[60vh] animate-fade-in">
            <Card className="w-full max-w-lg text-center p-12 border-dashed border-2 border-neutral-800 hover:border-white transition-colors group">
              <div className="w-20 h-20 bg-neutral-900 rounded-full flex items-center justify-center mx-auto mb-6 text-white group-hover:scale-110 transition-transform">
                <UploadIcon />
              </div>
              <h2 className="text-2xl font-bold mb-2 uppercase tracking-wide">Upload Photo</h2>
              <p className="text-neutral-500 mb-8 text-sm">
                Full body photo recommended. <br/>We preserve your identity (Face & Body).
              </p>
              
              <label className="relative inline-block">
                <Button variant="primary" className="pointer-events-none">
                  Select Photo
                </Button>
                <input 
                  type="file" 
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                  accept="image/*"
                  onChange={handleFileUpload}
                />
              </label>
            </Card>
          </div>
        )}

        {/* Phase 2 & 3: Analysis & Generation */}
        {(phase === AppPhase.ANALYSIS || phase === AppPhase.GENERATING_BASE) && (
          <div className="flex flex-col items-center justify-center min-h-[60vh] animate-fade-in">
            <Card className="max-w-md w-full text-center bg-black border-neutral-800">
              <Loader text={loading.message} />
              {state.analysis && (
                 <div className="mt-8 text-left bg-neutral-900/50 p-4 rounded-sm border-l-2 border-white text-sm text-neutral-400 animate-pulse">
                   <p className="font-bold text-white mb-1 uppercase text-xs tracking-wider">Analysis Data</p>
                   <p className="font-mono text-xs">"{state.analysis.build} build, {state.analysis.gender} presentation"</p>
                 </div>
              )}
            </Card>
          </div>
        )}

        {/* Phase 4: Editor */}
        {phase === AppPhase.EDITOR && state.baseMannequinUrl && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fade-in">
            
            {/* Left Panel: Layered Editor */}
            <div className="lg:col-span-5 space-y-6 h-full">
              <Card className="h-full flex flex-col border-neutral-800 bg-black">
                <div className="mb-6">
                  <h2 className="text-xl font-bold flex items-center gap-2 uppercase tracking-wide">
                    Wardrobe Layers
                  </h2>
                  <p className="text-xs text-neutral-500 mt-1">Configure your outfit. Top and Bottoms are mandatory.</p>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto pr-2 custom-scrollbar">
                  <LayerInput layerKey="headwear" label="Headwear" />
                  <LayerInput layerKey="topInner" label="Top (Shirt/Dress)" required />
                  <LayerInput layerKey="outerwear" label="Outerwear (Jacket/Coat)" />
                  <LayerInput layerKey="bottoms" label="Bottoms (Pants/Skirt)" required />
                  <LayerInput layerKey="footwear" label="Footwear" />
                  <LayerInput layerKey="accessories" label="Accessories (Bag/Backpack)" />
                </div>

                <div className="pt-6 mt-4 border-t border-neutral-900">
                  <Button 
                    onClick={handleTryOn} 
                    disabled={loading.isLoading} 
                    className="w-full py-4 text-lg"
                  >
                    {loading.isLoading ? 'Fabricating...' : 'Generate Fit'}
                  </Button>
                </div>
              </Card>
            </div>

            {/* Right Panel: Visualization */}
            <div className="lg:col-span-7 flex flex-col items-center gap-6">
               {/* Main Canvas */}
               <div className="relative w-full max-w-[500px] aspect-[9/16] rounded-sm overflow-hidden ring-1 ring-neutral-800 bg-neutral-900 group shadow-2xl">
                  {loading.isLoading && (
                    <div className="absolute inset-0 z-20 bg-black/90 backdrop-blur-sm flex items-center justify-center">
                       <Loader text={loading.message} />
                    </div>
                  )}
                  
                  <img 
                    src={state.currentOutfitUrl || ''} 
                    alt="Virtual Try On" 
                    className="w-full h-full object-cover"
                  />

                  <div className="absolute bottom-4 right-4 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                     <button 
                        onClick={() => setState(prev => ({ ...prev, currentOutfitUrl: prev.baseMannequinUrl }))}
                        className="bg-black/80 text-white border border-white/20 px-4 py-2 rounded-full text-[10px] uppercase font-bold hover:bg-white hover:text-black transition-colors flex items-center gap-2 backdrop-blur-md"
                      >
                        <RefreshIcon /> Reset to Base
                     </button>
                  </div>
               </div>

               {/* Comparison Strip */}
               <div className="w-full max-w-[500px] flex gap-4 justify-center">
                  <div className="text-center group">
                    <div className="w-16 h-24 rounded-sm overflow-hidden border border-neutral-800 mb-2 opacity-50 group-hover:opacity-100 transition-all cursor-pointer grayscale group-hover:grayscale-0" onClick={() => setState(prev => ({...prev, currentOutfitUrl: prev.originalImage}))}>
                       <img src={state.originalImage || ''} className="w-full h-full object-cover" alt="Original" />
                    </div>
                    <span className="text-[10px] text-neutral-600 uppercase tracking-wider">Original</span>
                  </div>
                  
                  <div className="text-center group">
                    <div className="w-16 h-24 rounded-sm overflow-hidden border border-neutral-800 mb-2 opacity-50 group-hover:opacity-100 transition-all cursor-pointer grayscale group-hover:grayscale-0" onClick={() => setState(prev => ({...prev, currentOutfitUrl: prev.baseMannequinUrl}))}>
                       <img src={state.baseMannequinUrl || ''} className="w-full h-full object-cover" alt="Base" />
                    </div>
                    <span className="text-[10px] text-neutral-600 uppercase tracking-wider">Base</span>
                  </div>

                  <div className="text-center">
                    <div className="w-16 h-24 rounded-sm overflow-hidden border-2 border-white mb-2 shadow-[0_0_15px_rgba(255,255,255,0.1)]">
                       <img src={state.currentOutfitUrl || ''} className="w-full h-full object-cover" alt="Current" />
                    </div>
                    <span className="text-[10px] text-white font-bold uppercase tracking-wider">Result</span>
                  </div>
               </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;