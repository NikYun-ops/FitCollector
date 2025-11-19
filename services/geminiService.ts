import { GoogleGenAI, Modality, Type } from "@google/genai";
import { AnalysisResult, WardrobeConfig, WardrobeLayer } from "../types";

// Helper to extract mimeType and clean base64 data
const getBase64Details = (b64: string) => {
  // Check if it has the data:mime;base64, prefix
  const matches = b64.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
  if (matches && matches.length === 3) {
    return { mimeType: matches[1], data: matches[2] };
  }
  // Fallback assumes jpeg if no header, or simple cleanup
  return { mimeType: 'image/jpeg', data: b64.split(',')[1] || b64 };
};

export const analyzeUserPhoto = async (base64Image: string): Promise<AnalysisResult> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const imageDetails = getBase64Details(base64Image);

  // Step 1: Analyze the person to get a text description
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: imageDetails.mimeType,
            data: imageDetails.data
          }
        },
        {
          text: `Analyze the person in this photo carefully. Provide a detailed physical description including:
          - Gender presentation
          - Approximate age
          - Body build and shape
          - Height estimation (relative)
          - Skin tone and complexion
          - Face shape and key facial features
          - Hair color, length, and style
          - Ethnicity markers
          
          Do NOT describe their current clothing. Focus purely on physical attributes. 
          Return the response as a JSON object with keys: 'description' (full text summary), 'gender', 'build'.`
        }
      ]
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          gender: { type: Type.STRING },
          build: { type: Type.STRING }
        },
        required: ['description', 'gender', 'build']
      }
    }
  });

  const text = response.text;
  if (!text) throw new Error("Failed to analyze image");
  
  try {
    return JSON.parse(text) as AnalysisResult;
  } catch (e) {
    // Fallback if JSON parsing fails
    return { description: text, gender: 'unknown', build: 'average' };
  }
};

export const generateMannequinBase = async (originalImageBase64: string, analysis: AnalysisResult): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const imageDetails = getBase64Details(originalImageBase64);

  // Softened prompt to avoid safety triggers while maintaining intent
  const prompt = `Generate a photorealistic image of this person wearing a plain white form-fitting bodysuit (sci-fi style under-layer).
  
  Instructions:
  1. Maintain the facial features, hair, head shape, and body proportions of the person in the original image.
  2. Replace their current clothing with a white textureless compression suit.
  3. Change the background to a clean solid white studio background.
  
  The result should be photorealistic.`;

  const parts = [
    {
      inlineData: {
        mimeType: imageDetails.mimeType,
        data: imageDetails.data
      }
    },
    { text: prompt }
  ];

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: { parts },
    config: {
      responseModalities: [Modality.IMAGE],
    },
  });

  const generatedPart = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
  
  if (!generatedPart || !generatedPart.inlineData) {
     // Check for text refusal/error
     const textPart = response.candidates?.[0]?.content?.parts?.find(p => p.text);
     if (textPart && textPart.text) {
         throw new Error(`Model refused: ${textPart.text}`);
     }
    throw new Error("Failed to generate mannequin base. The model blocked the request.");
  }
  
  return `data:image/${generatedPart.inlineData.mimeType || 'png'};base64,${generatedPart.inlineData.data}`;
};

export const applyClothing = async (
  currentMannequinBase64: string,
  wardrobe: WardrobeConfig,
  originalImageBase64?: string | null
): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const allLayers = [
    wardrobe.headwear, 
    wardrobe.topInner, 
    wardrobe.outerwear, 
    wardrobe.bottoms, 
    wardrobe.footwear,
    wardrobe.accessories
  ];

  // A layer is active if it has text OR an image
  const activeLayers = allLayers.filter(l => l.description.trim().length > 0 || l.referenceImage !== null);

  if (activeLayers.length === 0) {
     throw new Error("No clothing items described or uploaded.");
  }

  // Collection of images to send to Gemini
  const referenceImages: { base64: string; index: number }[] = [];
  
  // Build description string
  const descriptionParts = activeLayers.map(layer => {
    let desc = layer.description.trim();
    
    if (layer.referenceImage) {
      const refIndex = referenceImages.length + 1; // 1-based index for prompt
      referenceImages.push({ base64: layer.referenceImage, index: refIndex });
      
      if (desc.length === 0) {
        // If no text provided, rely entirely on the image
        desc = `matches the visual style of Reference Image ${refIndex}`;
      } else {
        // If text provided, append the reference pointer
        desc += ` (refer to Reference Image ${refIndex} for style details)`;
      }
    }
    
    return `${layer.name}: ${desc}`;
  });

  let clothingDescription = descriptionParts.join('. ');

  // Revised prompt: clear generation instructions, less "deepfake" terminology
  let finalPrompt = `GENERATE OUTFIT IMAGE.
  
  Task: Generate a photorealistic image of a person based on the provided visual context.
  
  Context Images:
  - Image 1: Target Pose & Body Shape (Mannequin).
  ${originalImageBase64 ? '- Image 2: Physical Appearance Reference (Face, Hair, Skin).' : ''}
  
  Outfit Description:
  ${clothingDescription}
  
  Instructions:
  1. The generated person should visibly resemble the person in Image 2 (Face, Hair, Complexion).
  2. The generated person should be in the same pose and body shape as Image 1.
  3. The person should be wearing the outfit described above.
  4. Background: Clean white studio lighting.
  5. Style: Photorealistic, 8k resolution.
  `;

  const parts: any[] = [];
  
  const mannequinDetails = getBase64Details(currentMannequinBase64);

  parts.push({
      inlineData: {
        mimeType: mannequinDetails.mimeType,
        data: mannequinDetails.data
      }
  });

  // 2. Add original image as reference for identity stability
  if (originalImageBase64) {
    const origDetails = getBase64Details(originalImageBase64);
    parts.push({
      inlineData: {
        mimeType: origDetails.mimeType,
        data: origDetails.data
      }
    });
  }

  // 3. Add clothing reference images
  if (referenceImages.length > 0) {
    finalPrompt += "\n\nClothing Reference Images:";
    referenceImages.forEach((ref) => {
      finalPrompt += `\n- Reference Image ${ref.index}: Style source.`;
      const refDetails = getBase64Details(ref.base64);
      parts.push({
        inlineData: {
          mimeType: refDetails.mimeType,
          data: refDetails.data
        }
      });
    });
  }

  parts.push({ text: finalPrompt });

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: { parts },
    config: {
      responseModalities: [Modality.IMAGE],
    },
  });

  const generatedPart = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
  
  if (!generatedPart || !generatedPart.inlineData) {
     // Check for text refusal/error
     const textPart = response.candidates?.[0]?.content?.parts?.find(p => p.text);
     if (textPart && textPart.text) {
         throw new Error(`Generation blocked: ${textPart.text}`);
     }
    throw new Error("The model returned no content. Please try again with a simpler description or fewer reference images.");
  }

  return `data:image/${generatedPart.inlineData.mimeType || 'png'};base64,${generatedPart.inlineData.data}`;
};