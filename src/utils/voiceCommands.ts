export type VoiceCommandResult =
  | { kind: 'color' }
  | { kind: 'bill' }
  | { kind: 'scan' }
  | { kind: 'uploadDoc' }
  | { kind: 'find'; query: string };

/**
 * Recognises spoken commands for clothes colour, bill reading, uploading a
 * document, quick scan, or defaults to object search for any other phrase.
 */
export function detectVoiceCommand(rawText: string): VoiceCommandResult {
  const cleaned = rawText
    .trim()
    .toLowerCase()
    .replace(/[?.!,।]+/g, ' ')
    .replace(/\s+/g, ' ');

  if (!cleaned) {
    return { kind: 'scan' };
  }

  // "upload document", "upload pdf", "read pdf", "दस्तावेज़ अपलोड", "पीडीएफ पढ़ो"
  if (
    /\b(upload|open|choose|select)\b.*\b(document|doc|pdf|file)\b/.test(cleaned) ||
    /\b(read)\b.*\b(pdf|document|uploaded)\b/.test(cleaned) ||
    /(दस्तावेज़\s*(अपलोड|खोलो|पढ़ो)|डॉक्यूमेंट\s*(अपलोड|खोलो|पढ़ो)|पीडीएफ\s*(अपलोड|खोलो|पढ़ो)|pdf\s*(अपलोड|पढ़ो))/i.test(
      cleaned
    )
  ) {
    return { kind: 'uploadDoc' };
  }

  // "what colour is this", "what color", "which colour", "रंग बताओ", "कौन सा रंग"
  if (
    /\b(what|which|tell|check|describe)\b.*\bcolou?rs?\b/.test(cleaned) ||
    /\bcolou?r\b\s*(is\s*this|of\s*this|please)?$/.test(cleaned) ||
    /(यह\s*कौन\s*सा\s*रंग|कौन\s*सा\s*रंग|रंग\s*बताओ|रंग\s*क्या\s*है|रंग\s*देखो|कपड़े\s*का\s*रंग)/.test(
      cleaned
    )
  ) {
    return { kind: 'color' };
  }

  // "read my bill", "read bill", "check my bill", "बिल पढ़ो", "मेरा बिल पढ़ो"
  if (
    /\b(read|check|scan|tell)\b.*\b(bill|receipt|invoice)\b/.test(cleaned) ||
    /^(my\s+)?(bill|receipt|invoice)$/.test(cleaned) ||
    /(बिल\s*पढ़ो|मेरा\s*बिल|बिल\s*बताओ|बिल\s*देखो|रसीद\s*पढ़ो|^बिल$)/.test(cleaned)
  ) {
    return { kind: 'bill' };
  }

  if (/^(scan|scan this|take photo|what is this|स्कैन|यह क्या है)$/.test(cleaned)) {
    return { kind: 'scan' };
  }

  // Strip leading "find / where is / खोजो" when routing to Find object
  const query = rawText
    .trim()
    .replace(/^(find|where is|where are|locate|look for|खोजो|ढूंढो|कहाँ है)\s+/i, '')
    .trim();

  return { kind: 'find', query: query || rawText.trim() };
}

export interface SpeechRecognitionResultLike {
  0?: { transcript?: string };
  isFinal?: boolean;
}

export interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function pickAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read audio recording.'));
    reader.readAsDataURL(blob);
  });
}
