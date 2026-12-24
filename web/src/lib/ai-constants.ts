export type AiProvider = "auto" | "gemini" | "openai";
export type ConcreteProvider = "gemini" | "openai";
export type AiTaskKind = "text" | "image" | "tts" | "stt";

export interface AiKeys {
  provider: AiProvider;
  geminiKey?: string;
  openaiKey?: string;
}

export interface RegionalVoiceOption {
  id: string;
  label: string;
  langCode: string;
  edgeVoice: string;
  openaiVoice: string;
  geminiVoice: string;
}

export const REGIONAL_VOICES: RegionalVoiceOption[] = [
  { id: "hi-IN-MadhurNeural", label: "Hindi — Male (Madhur)", langCode: "hi", edgeVoice: "hi-IN-MadhurNeural", openaiVoice: "onyx", geminiVoice: "Charon" },
  { id: "hi-IN-SwaraNeural", label: "Hindi — Female (Swara)", langCode: "hi", edgeVoice: "hi-IN-SwaraNeural", openaiVoice: "nova", geminiVoice: "Aoede" },
  { id: "en-IN-PrabhatNeural", label: "English (India) — Male", langCode: "en", edgeVoice: "en-IN-PrabhatNeural", openaiVoice: "echo", geminiVoice: "Puck" },
  { id: "en-IN-NeerjaNeural", label: "English (India) — Female", langCode: "en", edgeVoice: "en-IN-NeerjaNeural", openaiVoice: "shimmer", geminiVoice: "Kore" },
  { id: "en-US-AriaNeural", label: "English (Global) — Female", langCode: "en", edgeVoice: "en-US-AriaNeural", openaiVoice: "alloy", geminiVoice: "Zephyr" },
  { id: "mr-IN-AarohiNeural", label: "Marathi — Female (Aarohi)", langCode: "mr", edgeVoice: "mr-IN-AarohiNeural", openaiVoice: "nova", geminiVoice: "Aoede" },
  { id: "bn-IN-TanishaaNeural", label: "Bengali — Female (Tanishaa)", langCode: "bn", edgeVoice: "bn-IN-TanishaaNeural", openaiVoice: "nova", geminiVoice: "Kore" },
  { id: "ta-IN-PallaviNeural", label: "Tamil — Female (Pallavi)", langCode: "ta", edgeVoice: "ta-IN-PallaviNeural", openaiVoice: "shimmer", geminiVoice: "Aoede" },
  { id: "te-IN-ShrutiNeural", label: "Telugu — Female (Shruti)", langCode: "te", edgeVoice: "te-IN-ShrutiNeural", openaiVoice: "nova", geminiVoice: "Kore" },
  { id: "gu-IN-DhwaniNeural", label: "Gujarati — Female (Dhwani)", langCode: "gu", edgeVoice: "gu-IN-DhwaniNeural", openaiVoice: "alloy", geminiVoice: "Zephyr" },
  { id: "pa-IN-GurleenNeural", label: "Punjabi — Female (Gurleen)", langCode: "pa", edgeVoice: "pa-IN-GurleenNeural", openaiVoice: "shimmer", geminiVoice: "Aoede" },
  { id: "kn-IN-SapnaNeural", label: "Kannada — Female (Sapna)", langCode: "kn", edgeVoice: "kn-IN-SapnaNeural", openaiVoice: "nova", geminiVoice: "Kore" },
  { id: "ml-IN-SobhanaNeural", label: "Malayalam — Female (Sobhana)", langCode: "ml", edgeVoice: "ml-IN-SobhanaNeural", openaiVoice: "shimmer", geminiVoice: "Aoede" },
  { id: "ur-IN-GulNeural", label: "Urdu — Female (Gul)", langCode: "ur", edgeVoice: "ur-IN-GulNeural", openaiVoice: "onyx", geminiVoice: "Charon" },
];

export const TARGET_LANGUAGES = [
  "Hindi",
  "English",
  "Hinglish",
  "Marathi",
  "Bengali",
  "Tamil",
  "Telugu",
  "Gujarati",
  "Punjabi",
  "Kannada",
  "Malayalam",
  "Urdu",
  "Spanish",
  "French",
  "German",
  "Arabic",
  "Japanese",
];

// Recommended smart routing (primary → fallback) when provider === "auto"
export const SERVICE_ROUTING_TABLE: Record<
  AiTaskKind,
  { primary: ConcreteProvider; fallback: ConcreteProvider; reason: string }
> = {
  text: {
    primary: "gemini",
    fallback: "openai",
    reason: "Fast, large context & generous free tier → auto-switches to OpenAI on limit",
  },
  image: {
    primary: "openai",
    fallback: "gemini",
    reason: "Reliable image generation (DALL·E 3) → auto-switches to Gemini Imagen on limit",
  },
  tts: {
    primary: "openai",
    fallback: "gemini",
    reason: "Natural neural voice (TTS-1) → Gemini TTS → Free Google TTS fallback",
  },
  stt: {
    primary: "openai",
    fallback: "gemini",
    reason: "Whisper transcription → auto-switches to Gemini audio transcription on limit",
  },
};
