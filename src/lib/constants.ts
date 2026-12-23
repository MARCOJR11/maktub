export const AUDIO_SRC = '/assets/aistudio/Until_I_Found_You___Stephen_Sanchez_baec219b.m4a';
export const PHOTO_SRC = '/assets/aistudio/rasm_fb3c8efa.jpg';

export const COPY = {
  introHeadline: 'Maftuna, bu maktub faqat sen uchun',
  introHint: 'Ochish uchun bos',
  heartName: 'MAFTUNA',
  heartScrollHint: 'Pastga sur',
  photoCaption: 'Mening eng go‘zal manzaram',
  photoReplayHint: 'Qaytadan ko‘rish uchun rasmga bos',
  letterText:
    'Maftuna, sen hayotimga kirganingdan beri oddiy kunlar ham chiroyli bo‘lib qoldi. Kulganing menga kuch beradi, borliging esa xotirjamlik. Buni senga yana bir bor aytmoqchi edim: men seni juda yaxshi ko‘raman.',
  finalQuestion: 'Meni ham yaxshi ko‘rasanmi?',
  finalYes: 'Ha ❤️',
  finalOfCourse: 'Albatta ❤️',
  celebrationTitle: 'Men ham seni, Maftuna',
  celebrationSub: 'Sen mening eng chiroyli qismimsan',
  muteLabel: 'Musiqani o‘chirish',
  unmuteLabel: 'Musiqani yoqish',
} as const;

export const LOVE_PHRASES = [
  'Seni sevaman',
  'I love you',
  'Я тебя люблю',
  'Je t’aime',
  'Te amo',
  'Ti amo',
  'Ich liebe dich',
  'Seni seviyorum',
] as const;

export type SceneId = 'intro' | 'heart' | 'photo' | 'letter' | 'final';

export type PhotoPhase = 'idle' | 'spinning' | 'spiral' | 'forming' | 'revealed';

export type HeartMorphMode = 'gather' | 'heart' | 'toName' | 'name' | 'toHeart' | 'settled';
