import { AppLanguage, ScanCategory } from './types';

export const DEFAULT_PREFERENCES = {
  language: 'en' as AppLanguage,
  highContrastDark: false,
  autoSpeak: true,
  speechRate: 1.0,
  textSize: 'large' as const,
};

export interface CopyBundle {
  brand: string;
  skipToMain: string;
  nav: {
    home: string;
    volunteer: string;
    how: string;
    about: string;
    primaryNavLabel: string;
    mobileNavLabel: string;
  };
  langToggle: {
    label: string;
    ariaLabel: string;
  };
  home: {
    pageTitle: string;
    cameraRegionLabel: string;
    cameraReadyHint: string;
    cameraStarting: string;
    cameraOffTitle: string;
    cameraOffDesc: string;
    cameraDeniedTitle: string;
    cameraDeniedDesc: string;
    cameraUnsupportedTitle: string;
    cameraUnsupportedDesc: string;
    startCamera: string;
    pauseCamera: string;
    resumeCamera: string;
    switchCamera: string;
    torchOn: string;
    torchOff: string;
    uploadPhoto: string;
    uploadedPhotoLabel: string;
    clearPhoto: string;
    actionsHeading: string;
    scanButtonTitle: string;
    scanButtonSubtitle: string;
    scanButtonBusy: string;
    scanButtonAria: string;
    findObjectTitle: string;
    findObjectSubtitle: string;
    findObjectAria: string;
    findObjectBusy: string;
    findObjectAgain: string;
    findObjectSearchingAnnouncement: string;
    liveSearchStart: string;
    liveSearchStop: string;
    liveSearchStatus: string;
    liveSearchLimitReached: string;
    callVolunteerTitle: string;
    callVolunteerSubtitle: string;
    callHelperTitle: string;
    callHelperSubtitle: string;
    callHelperSavedSubtitle: string;
    emergencyTitle: string;
    emergencySubtitle: string;
    emergencyAria: string;
    emergencySpoken: string;
    nightTravelTitle: string;
    nightTravelSubtitle: string;
    nightTravelSubtitleActive: string;
    shortcutsHint: string;
    resultHeading: string;
    emptyResult: string;
    scanningAnnouncement: string;
    justNow: string;
    repeatAudio: string;
    stopAudio: string;
    loadingAudio: string;
    audioBlockedHint: string;
    copyText: string;
    copied: string;
    shareText: string;
    tryAgain: string;
    offlineError: string;
    timeoutError: string;
    callFamilyButton: string;
    callFamilyAria: string;
    noSpeechSupport: string;
    categories: Record<ScanCategory, string>;
    prefsHeading: string;
    autoSpeakLabel: string;
    speechRateLabel: string;
    textSizeLabel: string;
    textSizeOptions: { normal: string; large: string; xlarge: string };
    contrastLabel: string;
    contrastLight: string;
    contrastDark: string;
    on: string;
    off: string;
    vibrationLabel: string;
    testVibrationButton: string;
    testVibrationSupported: string;
    testVibrationUnsupported: string;
    askPhotoButton: string;
    voiceCmdLabel: string;
    voiceCmdListening: string;
    voiceCmdProcessing: string;
    voiceCmdAria: string;
    voiceCmdSpokenPrompt: string;
    moreHeading: string;
    uploadDocButton: string;
    uploadDocSubtitle: string;
    uploadDocGuideSpoken: string;
  };
  helper: {
    dialogTitle: string;
    close: string;
    introNoContact: string;
    nameLabel: string;
    namePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    phoneError: string;
    saveButton: string;
    savedCallButton: string;
    editButton: string;
    removeButton: string;
    shareResultButton: string;
    copyResultButton: string;
    copiedResult: string;
    noResultYet: string;
    nationalHelplineNote: string;
  };
  findObject: {
    dialogTitle: string;
    close: string;
    instructions: string;
    inputLabel: string;
    inputPlaceholder: string;
    micStart: string;
    micListening: string;
    micStop: string;
    micProcessing: string;
    micDenied: string;
    micUnsupported: string;
    micError: string;
    micHeard: string;
    submitButton: string;
    missingNameError: string;
  };
  askPhoto: {
    dialogTitle: string;
    close: string;
    instructions: string;
    micStart: string;
    inputLabel: string;
    inputPlaceholder: string;
    submitButton: string;
    askingBusy: string;
    missingQuestionError: string;
    noPhotoError: string;
    requestError: string;
  };
  documentReader: {
    dialogTitle: string;
    close: string;
    instructions: string;
    privacyNote: string;
    chooseFileButton: string;
    chooseAnotherButton: string;
    removeButton: string;
    readingBusy: string;
    readerHeading: string;
    readButton: string;
    pauseButton: string;
    continueButton: string;
    prevLineButton: string;
    nextLineButton: string;
    repeatButton: string;
    summariseButton: string;
    summarisingBusy: string;
    summaryHeading: string;
    askHeading: string;
    askPlaceholder: string;
    invalidTypeError: string;
    fileTooLargeError: string;
    readError: string;
    noDocumentError: string;
  };
  nightTravel: {
    dialogTitle: string;
    close: string;
    backButton: string;
    menuLead: string;
    spokenIntro: string;
    confirmNote: string;
    rideTitle: string;
    rideSubtitle: string;
    rideSpoken: string;
    rideWarningTitle: string;
    rideWarningBody: string;
    openRapidoButton: string;
    rideOpeningSpoken: string;
    rideTip: string;
    driverTitle: string;
    driverSubtitleEmpty: string;
    callPrefix: string;
    driverSpoken: string;
    driverConfirmText: string;
    openDiallerPrefix: string;
    openingDiallerSpoken: string;
    driverIntroForm: string;
    driverNameLabel: string;
    driverNamePlaceholder: string;
    saveDriverButton: string;
    driverSavedSpoken: string;
    familyTitle: string;
    familySubtitleEmpty: string;
    familySubtitleSaved: string;
    familySpoken: string;
    familyIntroForm: string;
    familyNameLabel: string;
    familyNamePlaceholder: string;
    saveFamilyButton: string;
    familySavedSpoken: string;
    locLoading: string;
    locReady: string;
    locUnavailable: string;
    retryLocation: string;
    waMessageWithLocation: string;
    waMessageNoLocation: string;
    openWhatsAppPrefix: string;
    waOpeningSpoken: string;
    editContactButton: string;
    removeContactButton: string;
    emergencyTitle: string;
    emergencySubtitle: string;
    emergencySpoken: string;
    emergencyConfirmTitle: string;
    emergencyConfirmBody: string;
    open112DiallerButton: string;
    opening112Spoken: string;
  };
  how: {
    heading: string;
    lead: string;
    stepsHeading: string;
    steps: Array<{ num: string; title: string; body: string }>;
    categoriesHeading: string;
    categoriesIntro: string;
    categoryDetails: Array<{
      category: Exclude<ScanCategory, 'unsure'>;
      title: string;
      rule: string;
      tip: string;
    }>;
    tipsHeading: string;
    tips: string[];
    shortcutsHeading: string;
    shortcutColKey: string;
    shortcutColAction: string;
    shortcuts: Array<{ key: string; action: string }>;
    safetyNoteHeading: string;
    safetyNote: string;
    replayTutorialButton: string;
    backToHome: string;
  };
  tutorial: {
    welcomeTitle: string;
    welcomeBody: string;
    startButton: string;
    skipButton: string;
    prevButton: string;
    nextButton: string;
    doneButton: string;
    steps: Array<{ title: string; body: string }>;
  };
  about: {
    heading: string;
    lead: string;
    missionHeading: string;
    missionBody: string;
    privacyHeading: string;
    privacyPoints: Array<{ title: string; body: string }>;
    safetyHeading: string;
    safetyBody: string;
    preferencesHeading: string;
    preferencesBody: string;
    resetPrefsButton: string;
    resetPrefsDone: string;
    backToHome: string;
  };
  footer: {
    note: string;
    copyright: string;
  };
}

export const COPY: Record<AppLanguage, CopyBundle> = {
  en: {
    brand: 'Saathi Sight',
    skipToMain: 'Skip to main content',
    nav: {
      home: 'Home',
      volunteer: 'Volunteers',
      how: 'How to use',
      about: 'About & privacy',
      primaryNavLabel: 'Primary navigation',
      mobileNavLabel: 'Page navigation',
    },
    langToggle: {
      label: 'हिन्दी',
      ariaLabel: 'Switch language to Hindi',
    },
    home: {
      pageTitle: 'Saathi Sight camera scanner',
      cameraRegionLabel: 'Camera preview',
      cameraReadyHint: 'Hold steady, then tap Scan.',
      cameraStarting: 'Opening your camera...',
      cameraOffTitle: 'Camera is paused',
      cameraOffDesc: 'Start the camera to scan live, or choose a photo from your device.',
      cameraDeniedTitle: 'Camera access is blocked',
      cameraDeniedDesc:
        'Allow camera permission in your browser settings, or upload a photo to scan right away.',
      cameraUnsupportedTitle: 'No live camera found',
      cameraUnsupportedDesc:
        'This browser or device does not provide a camera feed. You can still upload any photo.',
      startCamera: 'Start camera',
      pauseCamera: 'Pause camera',
      resumeCamera: 'Resume camera',
      switchCamera: 'Switch camera',
      torchOn: 'Flashlight on',
      torchOff: 'Flashlight off',
      uploadPhoto: 'Upload photo',
      uploadedPhotoLabel: 'Selected photo ready to scan',
      clearPhoto: 'Use live camera',
      actionsHeading: 'Scan or call a helper',
      scanButtonTitle: 'Scan',
      scanButtonSubtitle: 'Medicine, money, document, or scene',
      scanButtonBusy: 'Scanning photo...',
      scanButtonAria:
        'Scan photo: identify medicine, money, document, or other object and speak the result',
      findObjectTitle: 'Find object',
      findObjectSubtitle: 'Scan surroundings & locate an item',
      findObjectAria: 'Find object: say or type an object name and check if it is in front of the camera',
      findObjectBusy: 'Scanning surroundings...',
      findObjectAgain: 'Look again',
      findObjectSearchingAnnouncement: 'Scanning surroundings to look for the object. Please hold steady.',
      liveSearchStart: 'Start live search',
      liveSearchStop: 'Stop live search',
      liveSearchStatus: 'Live search on — move camera slowly',
      liveSearchLimitReached: 'Live search paused after 8 checks. Please tap Look again or Start live search to continue.',
      callVolunteerTitle: 'Call a volunteer',
      callVolunteerSubtitle: 'Live video and audio help',
      callHelperTitle: 'Call my helper',
      callHelperSubtitle: 'Call a trusted person or share the result',
      callHelperSavedSubtitle: 'Call',
      emergencyTitle: 'Emergency: Call 112',
      emergencySubtitle: 'India national emergency helpline',
      emergencyAria: 'Emergency: immediately call 112, India national emergency helpline',
      emergencySpoken: 'Calling emergency number 112.',
      nightTravelTitle: 'Night Travel Help',
      nightTravelSubtitle: 'Rapido, driver, family WhatsApp & 112',
      nightTravelSubtitleActive: 'Night hours (8 PM–6 AM) · Rapido, driver, family & 112',
      shortcutsHint: 'Keys: Space or 1 Scan · R Repeat · S Stop · H Helper',
      resultHeading: 'Scan result',
      emptyResult: 'Point your camera or upload a photo, then press Scan.',
      scanningAnnouncement: 'Scanning photo. Please hold steady for a moment.',
      justNow: 'Just now',
      repeatAudio: 'Repeat',
      stopAudio: 'Stop',
      loadingAudio: 'Loading voice...',
      audioBlockedHint: 'Your browser paused automatic sound. Tap Repeat to listen.',
      copyText: 'Copy',
      copied: 'Copied',
      shareText: 'Share',
      tryAgain: 'Retry',
      offlineError:
        'You appear to be offline. Please check your internet connection, then tap Retry or Call family.',
      timeoutError:
        'This took longer than 20 seconds. Please check your internet connection, then tap Retry or Call family.',
      callFamilyButton: 'Call family',
      callFamilyAria: 'Call family: open your phone dialler for your saved family or helper contact',
      noSpeechSupport: 'Spoken audio is not supported in this browser. Read the result below.',
      categories: {
        medicine: 'Medicine',
        money: 'Money',
        document: 'Document',
        other: 'Other object or scene',
        unsure: 'Not sure',
      },
      prefsHeading: 'Display and voice',
      autoSpeakLabel: 'Speak results automatically',
      speechRateLabel: 'Voice speed',
      textSizeLabel: 'Text size',
      textSizeOptions: { normal: 'Normal', large: 'Large', xlarge: 'Extra' },
      contrastLabel: 'Screen theme',
      contrastLight: 'Light',
      contrastDark: 'Dark',
      on: 'On',
      off: 'Off',
      vibrationLabel: 'Vibration and sound cues',
      testVibrationButton: 'Test',
      testVibrationSupported: 'Vibration and sound cue sent.',
      testVibrationUnsupported:
        'Sound cue played. Hardware vibration is blocked here (open directly in Chrome on Android with vibration on; iPhone Safari does not allow web vibration).',
      askPhotoButton: 'Ask a question',
      voiceCmdLabel: 'Voice',
      voiceCmdListening: 'Listening...',
      voiceCmdProcessing: 'Checking...',
      voiceCmdAria: 'Voice command: say what colour is this, read my bill, upload document, or an object name',
      voiceCmdSpokenPrompt:
        'Listening. Say what colour is this, read my bill, upload document, or an object name.',
      moreHeading: 'More',
      uploadDocButton: 'Upload document',
      uploadDocSubtitle: 'Read a PDF, JPG, or PNG aloud (max 6 MB)',
      uploadDocGuideSpoken:
        'Opening the More section. Please tap Upload document to open your file picker and choose a PDF, JPG, or PNG file.',
    },
    helper: {
      dialogTitle: 'Call a helper',
      close: 'Close',
      introNoContact:
        'Save a trusted family member, friend, or pharmacist phone number on this device so you can call them with one tap.',
      nameLabel: 'Helper name',
      namePlaceholder: 'For example, Priya or Brother',
      phoneLabel: 'Phone number',
      phonePlaceholder: 'For example, +91 98765 43210',
      phoneError: 'Please enter a valid phone number (at least 6 digits).',
      saveButton: 'Save helper',
      savedCallButton: 'Call',
      editButton: 'Change number',
      removeButton: 'Remove helper',
      shareResultButton: 'Share last scan result',
      copyResultButton: 'Copy last scan result',
      copiedResult: 'Last scan result copied',
      noResultYet: 'Scan an item first if you want to share the text with your helper.',
      nationalHelplineNote:
        'Your helper number is stored only in your browser and never sent to any server.',
    },
    findObject: {
      dialogTitle: 'Find object',
      close: 'Close',
      instructions:
        'Say or type the object you want to find. We will take a photo and tell you if it is on the left, centre, or right, and whether it looks near or far.',
      inputLabel: 'Object name',
      inputPlaceholder: 'For example, keys, bottle, glasses, phone',
      micStart: 'Speak object name',
      micListening: 'Listening... tap when done',
      micStop: 'Stop listening',
      micProcessing: 'Understanding your voice...',
      micDenied:
        'Microphone access is blocked. Please allow microphone permission in your browser settings, or type the object name below.',
      micUnsupported: 'Voice input is not supported in this browser. Please type the object name below.',
      micError: 'Could not hear clearly. Please try speaking again or type the object name.',
      micHeard: 'Heard:',
      submitButton: 'Take photo and find',
      missingNameError: 'Please say or type the object name first.',
    },
    askPhoto: {
      dialogTitle: 'Ask about this photo',
      close: 'Close',
      instructions:
        'Ask a question about the photo you just scanned by voice or typing. Answers come only from what is visible in the photo.',
      micStart: 'Speak your question',
      inputLabel: 'Your question',
      inputPlaceholder: 'For example, what colour is the collar? Or what is the total?',
      submitButton: 'Ask question',
      askingBusy: 'Checking photo...',
      missingQuestionError: 'Please say or type your question first.',
      noPhotoError: 'Please scan a photo first before asking a question.',
      requestError: 'Could not answer your question right now. Please try again.',
    },
    documentReader: {
      dialogTitle: 'Upload document',
      close: 'Close',
      instructions:
        'Choose a PDF, JPG, or PNG file from your device (maximum size 6 MB). We will extract the text in reading order, read it line by line, and let you summarise or ask questions.',
      privacyNote: 'Documents are never saved on this device or on our server.',
      chooseFileButton: 'Choose PDF, JPG, or PNG',
      chooseAnotherButton: 'Choose another file',
      removeButton: 'Remove',
      readingBusy: 'Reading document...',
      readerHeading: 'Document text',
      readButton: 'Read',
      pauseButton: 'Pause',
      continueButton: 'Continue',
      prevLineButton: 'Previous line',
      nextLineButton: 'Next line',
      repeatButton: 'Repeat',
      summariseButton: 'Summarise',
      summarisingBusy: 'Summarising...',
      summaryHeading: 'Summary',
      askHeading: 'Ask a question',
      askPlaceholder: 'Ask about this document (e.g. total, due date, name)',
      invalidTypeError: 'Please choose a PDF, JPG, or PNG file.',
      fileTooLargeError:
        'This file is too large. The maximum allowed size is 6 MB. Please choose a smaller PDF or image.',
      readError: 'Could not read this document right now. Please try again.',
      noDocumentError: 'Please upload a document first.',
    },
    nightTravel: {
      dialogTitle: 'Night Travel Help',
      close: 'Close',
      backButton: 'Back to Night Travel options',
      menuLead: 'Choose an option below. Nothing is booked or called without your confirmation.',
      spokenIntro:
        'Night travel help. Choose 1: Book a ride on Rapido. 2: Call my driver. 3: Tell my family on WhatsApp. Or Emergency 112.',
      confirmNote:
        'Saved numbers stay only on this device. You confirm every booking, message, or call yourself.',
      rideTitle: 'Book a ride',
      rideSubtitle: 'Open Rapido (auto or cab suggested)',
      rideSpoken:
        'Book a ride. Tap Open Rapido to visit the official Rapido website or app. You must complete the booking there. An auto or cab is safer at night. No ride has been booked.',
      rideWarningTitle: 'Complete booking in Rapido',
      rideWarningBody:
        'No ride has been booked. You must open the official Rapido website or app and complete the booking there yourself. For night travel, we suggest choosing an auto or cab.',
      openRapidoButton: 'Open Rapido',
      rideOpeningSpoken:
        'Opening Rapido. Please complete your booking there. Auto or cab is suggested.',
      rideTip:
        'Tip: Share your live ride details with a trusted family member once you board.',
      driverTitle: 'Call my driver',
      driverSubtitleEmpty: 'Save a trusted driver number on this device',
      callPrefix: 'Open dialler for',
      driverSpoken:
        'Call my driver. Tap the button below to open your phone dialler, then confirm the call yourself.',
      driverConfirmText:
        'Tap below to open your phone dialler with your saved driver number. Confirm the call on your phone.',
      openDiallerPrefix: 'Open dialler for',
      openingDiallerSpoken: 'Opening phone dialler. Please confirm the call yourself.',
      driverIntroForm:
        'Save a trusted driver name and phone number on this device for quick night travel calling.',
      driverNameLabel: 'Driver name',
      driverNamePlaceholder: 'For example, Ramesh Bhai',
      saveDriverButton: 'Save driver number',
      driverSavedSpoken: 'Driver number saved on this device.',
      familyTitle: 'Tell my family',
      familySubtitleEmpty: 'Save an emergency contact for WhatsApp',
      familySubtitleSaved: 'WhatsApp location to',
      familySpoken:
        'Tell my family. We prepared a WhatsApp message with your location link. Tap Open WhatsApp and confirm sending.',
      familyIntroForm:
        'Save your emergency family contact phone number (with country code if outside India) to prepare a WhatsApp message with your location.',
      familyNameLabel: 'Family contact name',
      familyNamePlaceholder: 'For example, Mom or Brother',
      saveFamilyButton: 'Save emergency contact',
      familySavedSpoken: 'Emergency contact saved. Fetching your location.',
      locLoading: 'Getting your current location...',
      locReady: 'Current location link ready',
      locUnavailable: 'Could not get GPS location right now (message still ready)',
      retryLocation: 'Retry GPS',
      waMessageWithLocation:
        'Hi, I am travelling at night and using Saathi Sight. Here is my current location:',
      waMessageNoLocation:
        'Hi, I am travelling at night and using Saathi Sight. My GPS location was unavailable, please call me to check in.',
      openWhatsAppPrefix: 'Open WhatsApp for',
      waOpeningSpoken: 'Opening WhatsApp. Please review and confirm sending the message.',
      editContactButton: 'Change number',
      removeContactButton: 'Remove',
      emergencyTitle: 'Emergency 112',
      emergencySubtitle: 'Open phone dialler for 112',
      emergencySpoken:
        'Emergency 112. Tap Open dialler for 112, then confirm the call in your phone dialler.',
      emergencyConfirmTitle: 'Open dialler for Emergency 112',
      emergencyConfirmBody:
        'Saathi Sight will open your phone dialler with 112 pre-filled. Please confirm the call yourself in the dialler.',
      open112DiallerButton: 'Open dialler for 112',
      opening112Spoken: 'Opening phone dialler for 112.',
    },
    how: {
      heading: 'How to use Saathi Sight',
      lead: 'Saathi Sight works directly inside your phone or computer browser with one large Scan button. There is no app to install and no account to create.',
      stepsHeading: 'Quick start in three steps',
      steps: [
        {
          num: '01',
          title: 'Open the camera or upload a photo',
          body: 'On the Home page, allow camera permission so the rear camera opens automatically. You can also tap Upload photo to scan a saved picture.',
        },
        {
          num: '02',
          title: 'Tap the large Scan button',
          body: 'Point the camera toward what you want to check, hold steady for one second, and tap Scan. Saathi Sight automatically detects the category first.',
        },
        {
          num: '03',
          title: 'Listen to the category and result',
          body: 'The category is spoken first and shown as a large heading on screen. Tap Repeat to hear it again, or tap Call a helper anytime you want a second pair of eyes.',
        },
      ],
      categoriesHeading: 'What Scan identifies',
      categoriesIntro: 'Every photo is sorted into one clear category before speaking the answer.',
      categoryDetails: [
        {
          category: 'medicine',
          title: 'Medicine',
          rule: 'Says "This looks like a medicine", reads only printed name, strength, and expiry date, never guesses, never gives dosage advice, and reminds you to confirm before taking it.',
          tip: 'Turn the strip or bottle in good light so the printed name and expiry date are flat and clear.',
        },
        {
          category: 'money',
          title: 'Money',
          rule: 'Says the Indian Rupee note value only when clearly visible. If folded, dark, or blurry, it asks you to retake the photo.',
          tip: 'Flatten folded notes on a plain surface or in your palm so the value number is unobstructed.',
        },
        {
          category: 'document',
          title: 'Document',
          rule: 'Reads printed or handwritten text aloud in natural reading order, such as bills, letters, bus boards, shop signs, and food packets.',
          tip: 'Hold flat papers about 15 to 20 cm away in bright, even light to reduce glare.',
        },
        {
          category: 'other',
          title: 'Other object or scene',
          rule: 'Says "This is not a medicine", then describes the scene briefly with any immediate obstacle mentioned first.',
          tip: 'Stand a short step back so the camera captures what is ahead as well as left and right.',
        },
      ],
      tipsHeading: 'Tips for clearer results',
      tips: [
        'If Saathi Sight is unsure of the category, it will tell you plainly and suggest retaking the photo or calling a helper.',
        'Use the flashlight button on phones when scanning medicine strips or rupee notes in dim rooms.',
        'In noisy markets, streets, or trains, earphones make spoken answers much easier to hear.',
        'Switch between English and हिन्दी anytime using the button at the top right corner.',
      ],
      shortcutsHeading: 'Keyboard shortcuts on computers',
      shortcutColKey: 'Key',
      shortcutColAction: 'Action',
      shortcuts: [
        { key: '1 / Space', action: 'Scan photo' },
        { key: 'R', action: 'Repeat last spoken result' },
        { key: 'S', action: 'Stop speaking immediately' },
        { key: 'H', action: 'Open Call a helper' },
      ],
      safetyNoteHeading: 'Important safety reminder',
      safetyNote:
        'Saathi Sight is a helpful companion, not a replacement for a white cane, guide, pharmacist, or doctor. Always verify medicines, expiry dates, moving traffic, and high-value cash with a trusted person.',
      replayTutorialButton: 'Replay tutorial',
      backToHome: 'Go to camera and Scan',
    },
    tutorial: {
      welcomeTitle: 'Welcome to Saathi Sight',
      welcomeBody:
        'Tap Start for a quick 4-step spoken guide to using Scan, Find object, Night Travel Help, and Emergency 112. You can skip now and replay it anytime from How to use.',
      startButton: 'Start',
      skipButton: 'Skip',
      prevButton: 'Back',
      nextButton: 'Next',
      doneButton: 'Done',
      steps: [
        {
          title: 'Scan anything',
          body: 'Point the camera and tap the large blue Scan button to identify medicine, money, documents, or nearby objects. You will feel one short vibration when the photo is taken, two when the result is ready, and three if there is an error.',
        },
        {
          title: 'Find object',
          body: 'Tap Find object to speak or type an item name. Saathi Sight tells you if it is on the left, centre, or right, and near or far. If it cannot see it, it tells you honestly and describes what is in front of you.',
        },
        {
          title: 'Volunteers, Night Travel & 112',
          body: 'Tap Call a volunteer for live video and audio help. From 8 PM to 6 AM, Night Travel Help moves near the top with Rapido, Call my driver, WhatsApp location to family, and Emergency 112.',
        },
        {
          title: 'Language, voice & privacy',
          body: 'Your language, speech speed, and saved phone numbers stay only on this device. Tap Repeat anytime to hear results again, or open How to use to replay this guide.',
        },
      ],
    },
    about: {
      heading: 'About and privacy',
      lead: 'Saathi Sight is built for blind and low-vision users across India who want a fast, respectful, browser-first visual companion without needing to install a separate app.',
      missionHeading: 'Built for everyday independence',
      missionBody:
        'Too many tools are buried inside complicated menus or locked behind app store installs. Saathi Sight opens straight to the camera, one large Scan button, Repeat, English/Hindi switching, and Call a helper — all in high-contrast legible type with spoken audio.',
      privacyHeading: 'How your privacy is protected',
      privacyPoints: [
        {
          title: 'Photos are captured only when you tap Scan',
          body: 'Saathi Sight never records continuous video and never sends anything in the background. A single still frame is taken only when you press Scan.',
        },
        {
          title: 'No photo gallery or account storage',
          body: 'You do not need an account, email, or phone number. Your image is sent securely over HTTPS to generate your spoken answer with storage turned off, and is discarded right after the response returns.',
        },
        {
          title: 'Settings and helper number stay on your device',
          body: 'Choices like language, dark contrast theme, text size, speech speed, and your saved helper phone number stay strictly inside your browser local storage.',
        },
        {
          title: 'No tracking or advertisements',
          body: 'We do not show ads, place tracking cookies, or sell personal information.',
        },
      ],
      safetyHeading: 'Limitations to keep in mind',
      safetyBody:
        'Automated image reading can make mistakes, especially in low light, heavy motion, rain, or glare. It may miss glass doors, wet floors, fast-moving vehicles, small printed expiry dates, or counterfeit banknotes. Please use your usual mobility tools and ask a trusted person for critical health, travel, or financial checks.',
      preferencesHeading: 'Your saved browser settings',
      preferencesBody:
        'If you are using a shared computer or phone, you can reset your saved language, text size, contrast theme, voice speed, and saved helper number back to default.',
      resetPrefsButton: 'Clear saved settings',
      resetPrefsDone: 'Saved browser settings and helper number have been cleared.',
      backToHome: 'Back to Home',
    },
    footer: {
      note: 'Made for phone and computer browsers across India.',
      copyright: '© 2026 Saathi Sight',
    },
  },
  hi: {
    brand: 'साथी साइट',
    skipToMain: 'मुख्य सामग्री पर जाएं',
    nav: {
      home: 'होम',
      volunteer: 'स्वयंसेवक',
      how: 'कैसे उपयोग करें',
      about: 'परिचय और गोपनीयता',
      primaryNavLabel: 'मुख्य नेविगेशन',
      mobileNavLabel: 'पेज नेविगेशन',
    },
    langToggle: {
      label: 'English',
      ariaLabel: 'भाषा अंग्रेजी में बदलें',
    },
    home: {
      pageTitle: 'साथी साइट कैमरा स्कैनर',
      cameraRegionLabel: 'कैमरा दृश्य',
      cameraReadyHint: 'कैमरा स्थिर रखें, फिर स्कैन दबाएं।',
      cameraStarting: 'कैमरा खुल रहा है...',
      cameraOffTitle: 'कैमरा रुका हुआ है',
      cameraOffDesc: 'सीधे स्कैन करने के लिए कैमरा चालू करें या फोन से कोई फोटो चुनें।',
      cameraDeniedTitle: 'कैमरा अनुमति बंद है',
      cameraDeniedDesc:
        'ब्राउज़र सेटिंग में कैमरा अनुमति दें, या तुरंत स्कैन करने के लिए फोटो अपलोड करें।',
      cameraUnsupportedTitle: 'लाइव कैमरा उपलब्ध नहीं है',
      cameraUnsupportedDesc:
        'इस डिवाइस या ब्राउज़र में कैमरा नहीं मिला। आप कोई भी फोटो अपलोड कर सकते हैं।',
      startCamera: 'कैमरा चालू करें',
      pauseCamera: 'कैमरा रोकें',
      resumeCamera: 'कैमरा फिर चालू करें',
      switchCamera: 'कैमरा बदलें',
      torchOn: 'फ्लैशलाइट चालू',
      torchOff: 'फ्लैशलाइट बंद',
      uploadPhoto: 'फोटो अपलोड करें',
      uploadedPhotoLabel: 'चुनी हुई फोटो स्कैन के लिए तैयार है',
      clearPhoto: 'लाइव कैमरा उपयोग करें',
      actionsHeading: 'स्कैन करें या मदद के लिए कॉल करें',
      scanButtonTitle: 'स्कैन करें',
      scanButtonSubtitle: 'दवाई, पैसे, दस्तावेज़ या दृश्य',
      scanButtonBusy: 'फोटो स्कैन हो रही है...',
      scanButtonAria:
        'स्कैन करें: दवाई, पैसे, दस्तावेज़ या अन्य वस्तु पहचानकर बोलकर बताएं',
      findObjectTitle: 'वस्तु खोजें',
      findObjectSubtitle: 'आसपास देखकर चीज़ की जगह बताएं',
      findObjectAria: 'वस्तु खोजें: वस्तु का नाम बोलें या लिखें और जानें कि वह कैमरे के सामने है या नहीं',
      findObjectBusy: 'आसपास देख रहे हैं...',
      findObjectAgain: 'फिर से खोजें',
      findObjectSearchingAnnouncement: 'वस्तु खोजने के लिए आसपास देख रहे हैं। कृपया स्थिर रहें।',
      liveSearchStart: 'लाइव खोज शुरू करें',
      liveSearchStop: 'लाइव खोज रोकें',
      liveSearchStatus: 'लाइव खोज चालू है — कैमरा धीरे-धीरे घुमाएं',
      liveSearchLimitReached: '8 जांच के बाद लाइव खोज रोक दी गई। जारी रखने के लिए फिर से खोजें या लाइव खोज शुरू करें दबाएं।',
      callVolunteerTitle: 'स्वयंसेवक को कॉल करें',
      callVolunteerSubtitle: 'लाइव वीडियो और ऑडियो मदद',
      callHelperTitle: 'मेरे मददगार को कॉल करें',
      callHelperSubtitle: 'भरोसेमंद व्यक्ति को कॉल करें या परिणाम भेजें',
      callHelperSavedSubtitle: 'कॉल करें',
      emergencyTitle: 'आपातकाल: 112 पर कॉल करें',
      emergencySubtitle: 'भारत का राष्ट्रीय आपातकालीन नंबर',
      emergencyAria: 'आपातकाल: तुरंत 112, भारत के राष्ट्रीय आपातकालीन नंबर पर कॉल करें',
      emergencySpoken: 'आपातकालीन नंबर 112 पर कॉल कर रहे हैं।',
      nightTravelTitle: 'रात यात्रा मदद',
      nightTravelSubtitle: 'Rapido, ड्राइवर, परिवार WhatsApp और 112',
      nightTravelSubtitleActive: 'रात्रि समय (रात 8 से सुबह 6) · Rapido, ड्राइवर, परिवार और 112',
      shortcutsHint: 'कुंजियां: Space या 1 स्कैन · R दोहराएं · S रोकें · H मदद',
      resultHeading: 'स्कैन परिणाम',
      emptyResult: 'कैमरा सामने रखें या फोटो अपलोड करें, फिर स्कैन करें दबाएं।',
      scanningAnnouncement: 'फोटो स्कैन हो रही है। कृपया एक सेकंड स्थिर रहें।',
      justNow: 'अभी',
      repeatAudio: 'फिर सुनें',
      stopAudio: 'रोकें',
      loadingAudio: 'आवाज़ लोड हो रही है...',
      audioBlockedHint: 'ब्राउज़र ने अपने आप आवाज़ रोक दी है। सुनने के लिए फिर सुनें दबाएं।',
      copyText: 'कॉपी करें',
      copied: 'कॉपी हो गया',
      shareText: 'शेयर करें',
      tryAgain: 'फिर कोशिश करें',
      offlineError:
        'आप अभी ऑफ़लाइन लग रहे हैं। कृपया इंटरनेट जांचें, फिर फिर कोशिश करें या परिवार को कॉल करें दबाएं।',
      timeoutError:
        'इस अनुरोध में 20 सेकंड से अधिक समय लगा। कृपया इंटरनेट जांचें, फिर फिर कोशिश करें या परिवार को कॉल करें दबाएं।',
      callFamilyButton: 'परिवार को कॉल करें',
      callFamilyAria: 'परिवार को कॉल करें: सहेजे गए परिवार या मददगार नंबर के लिए फोन डायलर खोलें',
      noSpeechSupport: 'इस ब्राउज़र में आवाज़ पढ़ने की सुविधा उपलब्ध नहीं है। नीचे लिखा परिणाम पढ़ें।',
      categories: {
        medicine: 'दवाई',
        money: 'पैसे',
        document: 'दस्तावेज़',
        other: 'अन्य वस्तु या दृश्य',
        unsure: 'निश्चित नहीं',
      },
      prefsHeading: 'स्क्रीन और आवाज़ सेटिंग',
      autoSpeakLabel: 'परिणाम अपने आप बोलकर सुनाएं',
      speechRateLabel: 'आवाज़ की गति',
      textSizeLabel: 'अक्षरों का आकार',
      textSizeOptions: { normal: 'सामान्य', large: 'बड़ा', xlarge: 'बहुत बड़ा' },
      contrastLabel: 'स्क्रीन थीम',
      contrastLight: 'हल्की',
      contrastDark: 'गहरी',
      on: 'चालू',
      off: 'बंद',
      vibrationLabel: 'वाइब्रेशन और ध्वनि संकेत',
      testVibrationButton: 'जांचें',
      testVibrationSupported: 'वाइब्रेशन और ध्वनि संकेत भेजा गया।',
      testVibrationUnsupported:
        'ध्वनि संकेत बजाया गया। यहाँ फ़ोन वाइब्रेशन उपलब्ध नहीं है (Android पर Chrome में सीधे खोलें और वाइब्रेशन चालू रखें; iPhone Safari वेब वाइब्रेशन नहीं देता)।',
      askPhotoButton: 'सवाल पूछें',
      voiceCmdLabel: 'आवाज़',
      voiceCmdListening: 'सुन रहे हैं...',
      voiceCmdProcessing: 'समझ रहे हैं...',
      voiceCmdAria:
        'आवाज़ कमांड: बोलें यह कौन सा रंग है, बिल पढ़ो, दस्तावेज़ अपलोड, या किसी वस्तु का नाम',
      voiceCmdSpokenPrompt:
        'सुन रहे हैं। बोलें यह कौन सा रंग है, बिल पढ़ो, दस्तावेज़ अपलोड, या किसी वस्तु का नाम।',
      moreHeading: 'अधिक',
      uploadDocButton: 'दस्तावेज़ अपलोड करें',
      uploadDocSubtitle: 'PDF, JPG या PNG पढ़कर सुनें (अधिकतम 6 MB)',
      uploadDocGuideSpoken:
        'अधिक विकल्प खोले गए हैं। फ़ाइल चुनने के लिए दस्तावेज़ अपलोड करें बटन दबाएं और PDF, JPG या PNG फ़ाइल चुनें।',
    },
    helper: {
      dialogTitle: 'मदद के लिए कॉल करें',
      close: 'बंद करें',
      introNoContact:
        'परिवार के किसी सदस्य, दोस्त या फ़ार्मासिस्ट का नंबर यहां सहेजें ताकि एक बार दबाने पर कॉल लग सके।',
      nameLabel: 'मददगार का नाम',
      namePlaceholder: 'जैसे: प्रिया या भैया',
      phoneLabel: 'फोन नंबर',
      phonePlaceholder: 'जैसे: +91 98765 43210',
      phoneError: 'कृपया सही फोन नंबर डालें (कम से कम 6 अंक)।',
      saveButton: 'नंबर सहेजें',
      savedCallButton: 'कॉल करें',
      editButton: 'नंबर बदलें',
      removeButton: 'नंबर हटाएं',
      shareResultButton: 'आखिरी स्कैन परिणाम भेजें',
      copyResultButton: 'आखिरी स्कैन परिणाम कॉपी करें',
      copiedResult: 'आखिरी परिणाम कॉपी हो गया',
      noResultYet: 'यदि परिणाम भेजना है तो पहले किसी वस्तु को स्कैन करें।',
      nationalHelplineNote:
        'आपका सहेजा हुआ नंबर केवल इसी ब्राउज़र में रहता है, किसी सर्वर पर नहीं भेजा जाता।',
    },
    findObject: {
      dialogTitle: 'वस्तु खोजें',
      close: 'बंद करें',
      instructions:
        'उस चीज़ का नाम बोलें या लिखें जिसे आप खोजना चाहते हैं। हम फोटो लेकर बताएंगे कि वह बाएं, बीच में या दाएं है, और पास या दूर दिख रही है।',
      inputLabel: 'वस्तु का नाम',
      inputPlaceholder: 'जैसे: चाबी, पानी की बोतल, चश्मा, फोन',
      micStart: 'वस्तु का नाम बोलें',
      micListening: 'सुन रहे हैं... बोलने के बाद दबाएं',
      micStop: 'सुनना बंद करें',
      micProcessing: 'आवाज़ समझ रहे हैं...',
      micDenied:
        'माइक्रोफोन की अनुमति बंद है। कृपया ब्राउज़र सेटिंग में अनुमति दें या नीचे नाम लिखें।',
      micUnsupported: 'इस ब्राउज़र में बोलकर लिखना उपलब्ध नहीं है। कृपया नीचे नाम लिखें।',
      micError: 'आवाज़ साफ़ नहीं सुनाई दी। कृपया दोबारा बोलें या नाम लिखें।',
      micHeard: 'सुना:',
      submitButton: 'फोटो लें और खोजें',
      missingNameError: 'कृपया पहले वस्तु का नाम बोलें या लिखें।',
    },
    askPhoto: {
      dialogTitle: 'इस फोटो के बारे में पूछें',
      close: 'बंद करें',
      instructions:
        'अभी स्कैन की गई फोटो के बारे में बोलकर या लिखकर सवाल पूछें। जवाब केवल उसी जानकारी से दिया जाएगा जो फोटो में साफ़ दिखती है।',
      micStart: 'अपना सवाल बोलें',
      inputLabel: 'आपका सवाल',
      inputPlaceholder: 'जैसे: कॉलर का रंग क्या है? या कुल रकम कितनी है?',
      submitButton: 'सवाल पूछें',
      askingBusy: 'फोटो देख रहे हैं...',
      missingQuestionError: 'कृपया पहले अपना सवाल बोलें या लिखें।',
      noPhotoError: 'सवाल पूछने से पहले कृपया कोई फोटो स्कैन करें।',
      requestError: 'इस सवाल का जवाब अभी नहीं मिल पाया। कृपया फिर कोशिश करें।',
    },
    documentReader: {
      dialogTitle: 'दस्तावेज़ अपलोड करें',
      close: 'बंद करें',
      instructions:
        'अपने फोन से PDF, JPG या PNG फ़ाइल चुनें (अधिकतम आकार 6 MB)। हम टेक्स्ट को सही क्रम में निकालकर पंक्ति दर पंक्ति पढ़ेंगे, और आप सारांश या सवाल पूछ सकते हैं।',
      privacyNote: 'आपके दस्तावेज़ इस डिवाइस या हमारे सर्वर पर कभी सहेजे नहीं जाते।',
      chooseFileButton: 'PDF, JPG या PNG चुनें',
      chooseAnotherButton: 'दूसरी फ़ाइल चुनें',
      removeButton: 'हटाएं',
      readingBusy: 'दस्तावेज़ पढ़ रहे हैं...',
      readerHeading: 'दस्तावेज़ का टेक्स्ट',
      readButton: 'पढ़ें',
      pauseButton: 'रोकें',
      continueButton: 'जारी रखें',
      prevLineButton: 'पिछली पंक्ति',
      nextLineButton: 'अगली पंक्ति',
      repeatButton: 'दोहराएं',
      summariseButton: 'सारांश बताएं',
      summarisingBusy: 'सारांश बना रहे हैं...',
      summaryHeading: 'सारांश',
      askHeading: 'सवाल पूछें',
      askPlaceholder: 'इस दस्तावेज़ से जुड़ा सवाल पूछें (जैसे कुल रकम, तारीख, नाम)',
      invalidTypeError: 'कृपया केवल PDF, JPG या PNG फ़ाइल चुनें।',
      fileTooLargeError:
        'यह फ़ाइल बहुत बड़ी है। अधिकतम सीमा 6 MB है। कृपया छोटी PDF या फ़ोटो चुनें।',
      readError: 'अभी दस्तावेज़ नहीं पढ़ा जा सका। कृपया फिर कोशिश करें।',
      noDocumentError: 'कृपया पहले कोई दस्तावेज़ अपलोड करें।',
    },
    nightTravel: {
      dialogTitle: 'रात यात्रा मदद',
      close: 'बंद करें',
      backButton: 'वापस विकल्पों पर जाएं',
      menuLead: 'नीचे से एक विकल्प चुनें। आपकी पुष्टि के बिना कोई बुकिंग या कॉल नहीं होगी।',
      spokenIntro:
        'रात यात्रा मदद। चुनें 1: Rapido से राइड बुक करें। 2: मेरे ड्राइवर को कॉल करें। 3: WhatsApp से परिवार को लोकेशन भेजें। या आपातकाल 112।',
      confirmNote:
        'सहेजे गए नंबर केवल इसी फोन में रहते हैं। हर बुकिंग, संदेश और कॉल की पुष्टि आप स्वयं करते हैं।',
      rideTitle: 'राइड बुक करें',
      rideSubtitle: 'Rapido खोलें (ऑटो या कैब चुनें)',
      rideSpoken:
        'राइड बुक करें। आधिकारिक Rapido वेबसाइट या ऐप खोलने के लिए Rapido खोलें दबाएं। बुकिंग आपको वहीं पूरी करनी होगी। रात में ऑटो या कैब बेहतर रहता है। अभी कोई राइड बुक नहीं हुई है।',
      rideWarningTitle: 'Rapido में बुकिंग पूरी करें',
      rideWarningBody:
        'अभी कोई राइड बुक नहीं हुई है। आपको आधिकारिक Rapido वेबसाइट या ऐप खोलकर बुकिंग स्वयं पूरी करनी होगी। रात की यात्रा के लिए ऑटो या कैब चुनना बेहतर है।',
      openRapidoButton: 'Rapido खोलें',
      rideOpeningSpoken:
        'Rapido खोल रहे हैं। कृपया बुकिंग वहीं पूरी करें। ऑटो या कैब चुनने की सलाह है।',
      rideTip:
        'सुझाव: सवारी में बैठने के बाद अपनी राइड की जानकारी किसी भरोसेमंद सदस्य के साथ शेयर करें।',
      driverTitle: 'मेरे ड्राइवर को कॉल करें',
      driverSubtitleEmpty: 'भरोसेमंद ड्राइवर का नंबर सहेजें',
      callPrefix: 'डायलर खोलें:',
      driverSpoken:
        'मेरे ड्राइवर को कॉल करें। फोन डायलर खोलने के लिए नीचे बटन दबाएं और फिर कॉल की पुष्टि करें।',
      driverConfirmText:
        'आपके सहेजे गए ड्राइवर नंबर के साथ फोन डायलर खुलेगा। फोन पर कॉल की पुष्टि स्वयं करें।',
      openDiallerPrefix: 'डायलर खोलें:',
      openingDiallerSpoken: 'फोन डायलर खोल रहे हैं। कृपया कॉल की पुष्टि स्वयं करें।',
      driverIntroForm:
        'रात यात्रा में जल्दी कॉल करने के लिए भरोसेमंद ड्राइवर का नाम और नंबर यहां सहेजें।',
      driverNameLabel: 'ड्राइवर का नाम',
      driverNamePlaceholder: 'जैसे: रमेश भैया',
      saveDriverButton: 'ड्राइवर नंबर सहेजें',
      driverSavedSpoken: 'ड्राइवर का नंबर सहेज लिया गया है।',
      familyTitle: 'परिवार को बताएं',
      familySubtitleEmpty: 'WhatsApp के लिए आपातकालीन नंबर सहेजें',
      familySubtitleSaved: 'WhatsApp लोकेशन:',
      familySpoken:
        'परिवार को बताएं। आपकी लोकेशन लिंक के साथ WhatsApp संदेश तैयार है। WhatsApp खोलें दबाकर भेजने की पुष्टि करें।',
      familyIntroForm:
        'अपनी लोकेशन के साथ WhatsApp संदेश तैयार करने के लिए परिवार के आपातकालीन संपर्क का नंबर सहेजें।',
      familyNameLabel: 'परिवार के सदस्य का नाम',
      familyNamePlaceholder: 'जैसे: मम्मी या भैया',
      saveFamilyButton: 'आपातकालीन संपर्क सहेजें',
      familySavedSpoken: 'आपातकालीन संपर्क सहेज लिया गया। लोकेशन ले रहे हैं।',
      locLoading: 'आपकी लोकेशन ली जा रही है...',
      locReady: 'लोकेशन लिंक तैयार है',
      locUnavailable: 'अभी GPS लोकेशन नहीं मिली (फिर भी संदेश तैयार है)',
      retryLocation: 'दोबारा लोकेशन लें',
      waMessageWithLocation:
        'नमस्ते, मैं रात में यात्रा कर रहा/रही हूँ और साथी साइट का उपयोग कर रहा/रही हूँ। मेरी वर्तमान लोकेशन यह है:',
      waMessageNoLocation:
        'नमस्ते, मैं रात में यात्रा कर रहा/रही हूँ और साथी साइट का उपयोग कर रहा/रही हूँ। GPS लोकेशन नहीं मिली, कृपया मुझे कॉल करके हालचाल ले लें।',
      openWhatsAppPrefix: 'WhatsApp खोलें:',
      waOpeningSpoken: 'WhatsApp खोल रहे हैं। कृपया संदेश जांचकर भेजने की पुष्टि करें।',
      editContactButton: 'नंबर बदलें',
      removeContactButton: 'हटाएं',
      emergencyTitle: 'आपातकाल 112',
      emergencySubtitle: '112 के लिए फोन डायलर खोलें',
      emergencySpoken:
        'आपातकाल 112। 112 के लिए डायलर खोलें दबाएं, फिर फोन डायलर में कॉल की पुष्टि करें।',
      emergencyConfirmTitle: 'आपातकाल 112 डायलर खोलें',
      emergencyConfirmBody:
        'साथी साइट 112 नंबर के साथ फोन डायलर खोलेगा। कृपया डायलर में कॉल की पुष्टि स्वयं करें।',
      open112DiallerButton: '112 के लिए डायलर खोलें',
      opening112Spoken: '112 के लिए फोन डायलर खोल रहे हैं।',
    },
    how: {
      heading: 'साथी साइट कैसे उपयोग करें',
      lead: 'साथी साइट सीधे आपके फोन या कंप्यूटर के ब्राउज़र में एक बड़े स्कैन बटन के साथ चलता है। कोई अलग ऐप डाउनलोड करने या खाता बनाने की ज़रूरत नहीं है।',
      stepsHeading: 'तीन आसान चरण',
      steps: [
        {
          num: '01',
          title: 'कैमरा खोलें या फोटो अपलोड करें',
          body: 'होम पेज पर कैमरा अनुमति दें ताकि पिछला कैमरा अपने आप खुल जाए। चाहें तो फोटो अपलोड करें बटन से सेव फोटो चुनें।',
        },
        {
          num: '02',
          title: 'बड़ा स्कैन बटन दबाएं',
          body: 'कैमरा उस चीज़ की तरफ़ रखें जिसे जांचना है, एक सेकंड स्थिर रखें और स्कैन करें दबाएं। साथी साइट पहले अपने आप श्रेणी पहचानता है।',
        },
        {
          num: '03',
          title: 'श्रेणी और परिणाम सुनें',
          body: 'सबसे पहले श्रेणी बोलकर बताई जाती है और स्क्रीन पर बड़े अक्षरों में दिखती है। दोबारा सुनने के लिए फिर सुनें, या किसी की राय के लिए मदद के लिए कॉल करें दबाएं।',
        },
      ],
      categoriesHeading: 'स्कैन क्या पहचानता है',
      categoriesIntro: 'उत्तर बोलने से पहले हर फोटो को एक साफ़ श्रेणी में रखा जाता है।',
      categoryDetails: [
        {
          category: 'medicine',
          title: 'दवाई',
          rule: 'कहता है "यह एक दवाई लगती है", केवल पैकेट पर लिखा नाम, ताकत और एक्सपायरी डेट पढ़ता है, कभी अंदाज़ा नहीं लगाता, कभी खुराक की सलाह नहीं देता और लेने से पहले पुष्टि की याद दिलाता है।',
          tip: 'अच्छी रोशनी में पत्ते या बोतल को घुमाएं ताकि नाम और एक्सपायरी डेट साफ़ दिखें।',
        },
        {
          category: 'money',
          title: 'पैसे',
          rule: 'नोट की कीमत केवल तब बताता है जब वह साफ़ दिखे। मुड़े हुए, धुंधले या अंधेरे नोट पर दोबारा फोटो लेने के लिए कहता है।',
          tip: 'मुड़े हुए नोट को हथेली या साफ़ सतह पर सीधा रखें ताकि संख्या साफ़ दिखे।',
        },
        {
          category: 'document',
          title: 'दस्तावेज़',
          rule: 'बिल, पत्र, बस बोर्ड, दुकान के नाम, मेनू और पैकेट पर लिखा टेक्स्ट क्रम से बोलकर पढ़ता है।',
          tip: 'चमक कम करने के लिए कागज़ को 15 से 20 सेमी दूर सीधी रोशनी में रखें।',
        },
        {
          category: 'other',
          title: 'अन्य वस्तु या दृश्य',
          rule: 'कहता है "यह दवाई नहीं है", फिर संक्षेप में वर्णन करता है और किसी भी बाधा को सबसे पहले बताता है।',
          tip: 'थोड़ा पीछे हटकर फोटो लें ताकि सामने, बाईं और दाईं तरफ़ की चीज़ें दिखें।',
        },
      ],
      tipsHeading: 'बेहतर परिणाम के लिए सुझाव',
      tips: [
        'यदि श्रेणी निश्चित न हो तो यह साफ़ कहता है और दूसरी फोटो लेने या मदद के लिए कॉल करने का सुझाव देता है।',
        'कम रोशनी में दवाई या नोट स्कैन करने के लिए फोन में फ्लैशलाइट बटन का उपयोग करें।',
        'भीड़-भाड़ वाले बाज़ार, सड़क या ट्रेन में ईयरफोन लगाने से आवाज़ साफ़ सुनाई देती है।',
        'ऊपर दाईं ओर के बटन से कभी भी हिंदी और English के बीच भाषा बदलें।',
      ],
      shortcutsHeading: 'कंप्यूटर पर कीबोर्ड शॉर्टकट',
      shortcutColKey: 'कुंजी',
      shortcutColAction: 'काम',
      shortcuts: [
        { key: '1 / Space', action: 'फोटो स्कैन करें' },
        { key: 'R', action: 'आखिरी परिणाम फिर से सुनें' },
        { key: 'S', action: 'आवाज़ तुरंत रोकें' },
        { key: 'H', action: 'मदद के लिए कॉल करें खोलें' },
      ],
      safetyNoteHeading: 'महत्वपूर्ण सुरक्षा सूचना',
      safetyNote:
        'साथी साइट केवल सहायक साथी है। यह छड़ी, मार्गदर्शक, डॉक्टर या फ़ार्मासिस्ट का विकल्प नहीं है। दवाई, एक्सपायरी डेट, ट्रैफ़िक और बड़ी नकदी की पुष्टि किसी भरोसेमंद व्यक्ति से अवश्य करें।',
      replayTutorialButton: 'गाइड फिर से सुनें',
      backToHome: 'कैमरा और स्कैन पर जाएं',
    },
    tutorial: {
      welcomeTitle: 'साथी साइट में आपका स्वागत है',
      welcomeBody:
        'स्कैन, वस्तु खोजें, रात यात्रा मदद और आपातकाल 112 को समझने के लिए 4 आसान चरणों की आवाज़ गाइड शुरू करने हेतु शुरू करें दबाएं। आप अभी छोड़ें दबाकर बाद में इसे फिर देख सकते हैं।',
      startButton: 'शुरू करें',
      skipButton: 'छोड़ें',
      prevButton: 'पीछे',
      nextButton: 'आगे',
      doneButton: 'समाप्त',
      steps: [
        {
          title: 'कुछ भी स्कैन करें',
          body: 'कैमरा सामने रखकर बड़ा स्कैन बटन दबाएं। फोटो लेते समय एक बार, परिणाम तैयार होने पर दो बार, और समस्या होने पर तीन बार वाइब्रेशन होगा।',
        },
        {
          title: 'वस्तु खोजें',
          body: 'वस्तु खोजें दबाकर चीज़ का नाम बोलें या लिखें। साथी साइट बताएगा कि वह बाएं, बीच में या दाएं और पास या दूर है। न दिखने पर यह साफ़ बताता है और आसपास का दृश्य बताता है।',
        },
        {
          title: 'स्वयंसेवक, रात यात्रा और 112',
          body: 'लाइव वीडियो और ऑडियो मदद के लिए स्वयंसेवक को कॉल करें। रात 8 से सुबह 6 बजे तक रात यात्रा मदद ऊपर आ जाता है, जिसमें Rapido, ड्राइवर कॉल, परिवार WhatsApp लोकेशन और आपातकाल 112 मिलते हैं।',
        },
        {
          title: 'भाषा, आवाज़ और गोपनीयता',
          body: 'आपकी भाषा, आवाज़ की गति और सहेजे गए नंबर केवल इसी फोन में रहते हैं। परिणाम फिर सुनने के लिए फिर सुनें दबाएं, और यह गाइड कैसे उपयोग करें पेज से कभी भी फिर चलाएं।',
        },
      ],
    },
    about: {
      heading: 'परिचय और गोपनीयता',
      lead: 'साथी साइट भारत के दृष्टिहीन और कम रोशनी वाले उपयोगकर्ताओं के लिए एक सरल, तेज़ और सम्मानजनक ब्राउज़र-आधारित सहायक है, जिसे बिना किसी ऐप इंस्टॉल किए उपयोग किया जा सकता है।',
      missionHeading: 'रोज़मर्रा की आत्मनिर्भरता के लिए',
      missionBody:
        'अधिकांश सेवाएं कठिन मेनू या ऐप इंस्टॉल के पीछे छिपी रहती हैं। साथी साइट सीधे कैमरा, एक बड़े स्कैन बटन, फिर सुनें, हिंदी/English स्विच और मदद के लिए कॉल करें पर खुलता है।',
      privacyHeading: 'आपकी गोपनीयता कैसे सुरक्षित रहती है',
      privacyPoints: [
        {
          title: 'फोटो केवल स्कैन दबाने पर ली जाती है',
          body: 'साथी साइट लगातार वीडियो रिकॉर्ड नहीं करता और पीछे से कुछ नहीं भेजता। केवल स्कैन बटन दबाने पर ही एक स्थिर फोटो ली जाती है।',
        },
        {
          title: 'कोई खाता या फोटो संग्रह नहीं',
          body: 'उपयोग के लिए लॉगिन, ईमेल या फोन नंबर नहीं चाहिए। आपकी फोटो सुरक्षित HTTPS से केवल जवाब बनाने के लिए बिना स्टोर किए भेजी जाती है और उत्तर मिलते ही हटा दी जाती है।',
        },
        {
          title: 'सेटिंग्स और मददगार नंबर आपके फोन में रहते हैं',
          body: 'भाषा, थीम, अक्षर आकार, आवाज़ की गति और मददगार का फोन नंबर केवल आपके ब्राउज़र में सहेजा जाता है।',
        },
        {
          title: 'कोई ट्रैकिंग या विज्ञापन नहीं',
          body: 'हम विज्ञापन नहीं दिखाते, ट्रैकिंग कुकी नहीं लगाते और व्यक्तिगत जानकारी साझा नहीं करते।',
        },
      ],
      safetyHeading: 'ध्यान रखने योग्य सीमाएं',
      safetyBody:
        'कम रोशनी, तेज़ हलचल, बारिश या चमक में ऑटोमैटिक पहचान से चूक हो सकती है। कांच के दरवाज़े, गीले फर्श, तेज़ वाहन, बहुत छोटे अक्षर या नकली नोट पूरी तरह नहीं पहचाने जा सकते। कृपया अपनी सामान्य सावधानी और भरोसेमंद सहायता बनाए रखें।',
      preferencesHeading: 'ब्राउज़र में सहेजी गई सेटिंग्स',
      preferencesBody:
        'यदि आप किसी साझा फोन या कंप्यूटर का उपयोग कर रहे हैं, तो अपनी भाषा, थीम, अक्षर आकार, आवाज़ की गति और मददगार नंबर यहां से साफ़ कर सकते हैं।',
      resetPrefsButton: 'सहेजी गई सेटिंग्स हटाएं',
      resetPrefsDone: 'ब्राउज़र की सेटिंग्स और मददगार नंबर हटा दिए गए हैं।',
      backToHome: 'होम पर वापस जाएं',
    },
    footer: {
      note: 'भारत भर के फोन और कंप्यूटर ब्राउज़र के लिए निर्मित।',
      copyright: '© 2026 साथी साइट',
    },
  },
};
