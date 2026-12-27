import type { MedicineInfo } from '@/types';

/**
 * Phase 1 Local Educational Medicine Reference Database.
 * In Phase 4, this will be augmented by the secure Supabase + Gemini Edge Function.
 * All entries are strictly educational and never constitute medical advice or prescriptions.
 */
export const MEDICINE_DATABASE: MedicineInfo[] = [
  {
    id: 'paracetamol-500',
    name: 'Paracetamol',
    genericName: 'Acetaminophen',
    brandNames: ['Dolo 650', 'Calpol', 'Crocin', 'Tylenol'],
    purpose: 'Pain reliever (analgesic) and fever reducer (antipyretic).',
    commonUses: [
      'Mild to moderate headache, toothache, or body aches',
      'Reducing fever associated with viral or bacterial infections',
      'Post-vaccination fever or discomfort',
    ],
    howItWorks:
      'Works primarily in the central nervous system to block pain signals and regulate the body temperature center in the brain.',
    commonSideEffects: [
      'Generally well tolerated at recommended doses',
      'Mild nausea or stomach upset in some individuals',
    ],
    seriousSideEffects: [
      'Liver injury or toxicity if taken above the maximum daily limit',
      'Rare severe skin reactions (rash, blistering)',
      'Allergic reaction (swelling, difficulty breathing)',
    ],
    precautions: [
      'Do not exceed the total daily dose advised by your doctor or product label.',
      'Check other cold/flu medicines to avoid accidental double-dosing of paracetamol.',
      'Use caution if you have liver disease or regularly consume alcohol.',
    ],
    potentialInteractions: [
      'Warfarin (may increase bleeding risk with prolonged high-dose use)',
      'Other paracetamol-containing combination tablets',
      'Certain anti-seizure medications',
    ],
    generalUsage:
      'Typically taken orally with water, with or without food. Follow the exact interval and duration prescribed by your doctor.',
    whenToSeekAdvice:
      'Seek immediate medical care if fever persists beyond 3 days, pain worsens, or you notice yellowing of eyes/skin, dark urine, or severe nausea.',
    tamilExplanation:
      'பாராசிட்டமால் (Paracetamol) என்பது காய்ச்சலைக் குறைக்கவும், தலைவலி, உடல் வலி போன்ற லேசான முதல் மிதமான வலிகளைக் குறைக்கவும் பயன்படும் பொதுவான மருந்தாகும். மருத்துவர் பரிந்துரைத்த அளவைத் தாண்டி எடுத்துக்கொள்ளக் கூடாது; அதிக அளவு கல்லீரலைப் பாதிக்கலாம்.',
    confidence: 'high',
  },
  {
    id: 'amoxicillin-500',
    name: 'Amoxicillin',
    genericName: 'Amoxicillin Trihydrate',
    brandNames: ['Mox', 'Amoxil', 'Novamox', 'Almox'],
    purpose: 'Penicillin-class antibiotic used to treat bacterial infections.',
    commonUses: [
      'Bacterial ear, nose, throat, and sinus infections',
      'Lower respiratory tract infections (e.g., bronchitis, pneumonia)',
      'Urinary tract and dental bacterial infections',
    ],
    howItWorks:
      'Stops bacteria from building protective cell walls, causing the bacteria to break down and die. It does not treat viral infections like the common cold.',
    commonSideEffects: [
      'Mild diarrhea or loose stools',
      'Nausea or mild stomach upset',
      'Mild skin rash',
    ],
    seriousSideEffects: [
      'Severe allergic reaction (anaphylaxis, hives, facial swelling)',
      'Severe or persistent watery diarrhea',
      'Yellowing of skin or eyes',
    ],
    precautions: [
      'Inform your doctor if you have ever had an allergy to penicillin or cephalosporin antibiotics.',
      'Complete the full prescribed course as directed by your doctor even if symptoms improve early.',
    ],
    potentialInteractions: [
      'Methotrexate',
      'Oral anticoagulants such as warfarin',
      'Allopurinol (may increase likelihood of skin rash)',
    ],
    generalUsage:
      'Usually taken at evenly spaced intervals with a full glass of water, with or without food.',
    whenToSeekAdvice:
      'Stop and seek urgent medical help if you develop hives, swelling of lips/tongue, breathing trouble, or severe diarrhea.',
    tamilExplanation:
      'அமாக்சிசிலின் (Amoxicillin) என்பது பாக்டீரியா தொற்றுகளுக்கு எதிராகச் செயல்படும் ஒரு ஆன்டிபயாடிக் மருந்தாகும். சளி, காய்ச்சல் போன்ற வைரஸ் தொற்றுகளுக்கு இது வேலை செய்யாது. பென்சிலின் ஒவ்வாமை இருந்தால் மருத்துவரிடம் கட்டாயம் தெரிவிக்கவும்.',
    confidence: 'high',
  },
  {
    id: 'metformin-500',
    name: 'Metformin',
    genericName: 'Metformin Hydrochloride',
    brandNames: ['Glycomet', 'Glucophage', 'Obimet'],
    purpose: 'First-line oral medication used to help manage blood sugar in Type 2 diabetes.',
    commonUses: [
      'Controlling high blood glucose in Type 2 diabetes mellitus',
      'Sometimes prescribed for insulin resistance or PCOS under medical supervision',
    ],
    howItWorks:
      'Reduces glucose production in the liver and improves the body’s sensitivity to insulin so muscles absorb sugar more effectively.',
    commonSideEffects: [
      'Stomach upset, nausea, or bloating (often improves when taken with meals)',
      'Mild diarrhea or metallic taste',
    ],
    seriousSideEffects: [
      'Lactic acidosis (very rare but serious: unusual muscle pain, dizziness, rapid breathing)',
      'Vitamin B12 deficiency with long-term use',
    ],
    precautions: [
      'Inform your doctor before any medical imaging test using iodinated contrast dye.',
      'Use caution with significant kidney impairment or heavy alcohol intake.',
    ],
    potentialInteractions: [
      'Iodinated contrast media',
      'Alcohol (increases risk of lactic acidosis and low blood sugar)',
      'Certain diuretics or corticosteroids',
    ],
    generalUsage:
      'Commonly taken with or immediately after meals to minimize stomach discomfort. Do not crush extended-release tablets.',
    whenToSeekAdvice:
      'Contact a doctor promptly if you experience unusual fatigue, severe drowsiness, stomach pain with vomiting, or rapid breathing.',
    tamilExplanation:
      'மெட்ஃபார்மின் (Metformin) என்பது வகை 2 சர்க்கரை நோயைக் கட்டுப்படுத்தப் பயன்படும் முக்கிய மருந்தாகும். இது கல்லீரலில் சர்க்கரை உற்பத்தியைக் குறைத்து இன்சுலின் செயல்பாட்டை மேம்படுத்துகிறது. வயிற்று உபாதையைத் தவிர்க்க உணவோடு எடுத்துக்கொள்வது வழக்கம்.',
    confidence: 'high',
  },
  {
    id: 'atorvastatin-10',
    name: 'Atorvastatin',
    genericName: 'Atorvastatin Calcium',
    brandNames: ['Atorva', 'Lipitor', 'Storvas', 'Tonact'],
    purpose: 'Statin medication used to lower LDL cholesterol and triglycerides.',
    commonUses: [
      'Managing high cholesterol and lipid levels',
      'Reducing long-term risk of heart attack and stroke in at-risk adults',
    ],
    howItWorks:
      'Blocks an enzyme in the liver (HMG-CoA reductase) responsible for producing cholesterol.',
    commonSideEffects: [
      'Mild muscle aches or joint discomfort',
      'Mild headache or digestive upset',
    ],
    seriousSideEffects: [
      'Unexplained severe muscle pain, tenderness, or weakness',
      'Elevated liver enzymes',
    ],
    precautions: [
      'Avoid large amounts of grapefruit juice while taking atorvastatin.',
      'Not recommended during pregnancy or breastfeeding.',
    ],
    potentialInteractions: [
      'Certain antifungals (ketoconazole, itraconazole)',
      'Macrolide antibiotics (clarithromycin)',
      'Cyclosporine and gemfibrozil',
    ],
    generalUsage:
      'Taken once daily, typically in the evening or at the same time each day, with or without food.',
    whenToSeekAdvice:
      'Report unexplained muscle pain, weakness, dark-colored urine, or yellowing of the skin to your doctor promptly.',
    tamilExplanation:
      'அட்டோர்வாஸ்டாடின் (Atorvastatin) என்பது இரத்தத்தில் உள்ள கெட்ட கொழுப்பைக் (LDL) குறைத்து இதய நோய் அபாயத்தைக் குறைக்க உதவும் மருந்தாகும். காரணமின்றி தீவிர தசை வலி ஏற்பட்டால் மருத்துவரை அணுகவும்.',
    confidence: 'high',
  },
  {
    id: 'pantoprazole-40',
    name: 'Pantoprazole',
    genericName: 'Pantoprazole Sodium',
    brandNames: ['Pan 40', 'Pantocid', 'Protonix'],
    purpose: 'Proton pump inhibitor (PPI) that reduces stomach acid production.',
    commonUses: [
      'Acid reflux (GERD) and heartburn',
      'Stomach or duodenal ulcers',
      'Protecting the stomach lining when prescribed alongside pain relievers',
    ],
    howItWorks:
      'Blocks the acid-producing proton pumps in the lining of the stomach.',
    commonSideEffects: [
      'Headache',
      'Mild nausea, gas, or constipation',
    ],
    seriousSideEffects: [
      'Low magnesium levels or bone fracture risk with prolonged unsupervised use',
      'Severe persistent diarrhea',
    ],
    precautions: [
      'Long-term daily use should be periodically reviewed by your doctor.',
      'Swallow enteric-coated tablets whole; do not crush or chew.',
    ],
    potentialInteractions: [
      'Clopidogrel (discuss with doctor)',
      'Methotrexate',
      'Medications requiring stomach acid for absorption (e.g., certain antifungals)',
    ],
    generalUsage:
      'Usually taken once daily 30 to 60 minutes before breakfast.',
    whenToSeekAdvice:
      'Seek medical care if you have difficulty swallowing, persistent vomiting, unexplained weight loss, or black stools.',
    tamilExplanation:
      'பாண்டோபிரசோல் (Pantoprazole) என்பது வயிற்றில் சுரக்கும் அதிகப்படியான அமிலத்தைக் குறைக்கும் மருந்தாகும். நெஞ்செரிச்சல், அல்சர் மற்றும் அமில எதுக்களிப்புக்குப் பயன்படுகிறது. வழக்கமாக காலை உணவுக்கு 30 நிமிடங்களுக்கு முன் முழுதாக விழுங்க வேண்டும்.',
    confidence: 'high',
  },
  {
    id: 'cetirizine-10',
    name: 'Cetirizine',
    genericName: 'Cetirizine Hydrochloride',
    brandNames: ['Cetzine', 'Zyrtec', 'Alerid', 'Okacet'],
    purpose: 'Second-generation antihistamine used to relieve allergy symptoms.',
    commonUses: [
      'Sneezing, runny nose, and itchy watery eyes',
      'Skin hives (urticaria) and allergic itching',
    ],
    howItWorks:
      'Blocks histamine (H1) receptors in the body to calm allergic reactions.',
    commonSideEffects: [
      'Mild drowsiness or fatigue in some people',
      'Dry mouth',
    ],
    seriousSideEffects: [
      'Rare allergic reaction or urinary difficulty',
    ],
    precautions: [
      'Be cautious when driving or operating machinery until you know if it makes you drowsy.',
      'Avoid alcohol as it can increase drowsiness.',
    ],
    potentialInteractions: [
      'Alcohol and sedatives',
      'Central nervous system depressants',
    ],
    generalUsage:
      'Typically taken once daily in the evening with water.',
    whenToSeekAdvice:
      'Seek emergency care if allergic symptoms include lip/throat swelling or shortness of breath.',
    tamilExplanation:
      'செட்டிரிசின் (Cetirizine) என்பது தும்மல், மூக்கு ஒழுகுதல், தோல் அரிப்பு போன்ற ஒவ்வாமை அறிகுறிகளைக் குறைக்கும் மருந்தாகும். சிலருக்கு லேசான தூக்கக் கலக்கம் ஏற்படலாம்.',
    confidence: 'high',
  },
];

export function searchMedicines(query: string): MedicineInfo[] {
  const q = query.trim().toLowerCase();
  if (!q) return MEDICINE_DATABASE;
  return MEDICINE_DATABASE.filter(
    (med) =>
      med.name.toLowerCase().includes(q) ||
      (med.genericName?.toLowerCase().includes(q) ?? false) ||
      med.brandNames.some((b) => b.toLowerCase().includes(q)) ||
      med.purpose.toLowerCase().includes(q)
  );
}

export function getMedicineById(id: string): MedicineInfo | undefined {
  return MEDICINE_DATABASE.find((med) => med.id === id);
}

export function matchMedicineByName(name: string): MedicineInfo | undefined {
  const q = name.trim().toLowerCase();
  if (!q) return undefined;
  return MEDICINE_DATABASE.find(
    (med) =>
      med.name.toLowerCase() === q ||
      q.includes(med.name.toLowerCase()) ||
      med.brandNames.some((b) => q.includes(b.toLowerCase()))
  );
}
