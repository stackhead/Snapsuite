'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';

const ACCENT = 'rgb(168,85,247)';

interface WesternSign {
  name: string;
  symbol: string;
  range: string;
  personality: string;
}

const WESTERN_SIGNS: WesternSign[] = [
  { name: 'Capricorn',   symbol: '♑', range: 'Dec 22 – Jan 19', personality: 'Disciplined, responsible, and ambitious. You are a born leader who values hard work and long-term goals.' },
  { name: 'Aquarius',    symbol: '♒', range: 'Jan 20 – Feb 18', personality: 'Independent, inventive, and humanitarian. You march to your own beat and care deeply about the world.' },
  { name: 'Pisces',      symbol: '♓', range: 'Feb 19 – Mar 20', personality: 'Intuitive, compassionate, and artistic. You feel emotions deeply and have a rich inner world.' },
  { name: 'Aries',       symbol: '♈', range: 'Mar 21 – Apr 19', personality: 'Courageous, enthusiastic, and pioneering. You dive headfirst into challenges with unstoppable energy.' },
  { name: 'Taurus',      symbol: '♉', range: 'Apr 20 – May 20', personality: 'Reliable, patient, and practical. You appreciate beauty, comfort, and the finer things in life.' },
  { name: 'Gemini',      symbol: '♊', range: 'May 21 – Jun 20', personality: 'Curious, adaptable, and witty. You thrive on variety, communication, and mental stimulation.' },
  { name: 'Cancer',      symbol: '♋', range: 'Jun 21 – Jul 22', personality: 'Nurturing, intuitive, and loyal. Your home and loved ones are the center of your universe.' },
  { name: 'Leo',         symbol: '♌', range: 'Jul 23 – Aug 22', personality: 'Confident, generous, and charismatic. You love the spotlight and inspire others with your warmth.' },
  { name: 'Virgo',       symbol: '♍', range: 'Aug 23 – Sep 22', personality: 'Analytical, meticulous, and helpful. You notice every detail and take pride in doing things well.' },
  { name: 'Libra',       symbol: '♎', range: 'Sep 23 – Oct 22', personality: 'Diplomatic, charming, and fair-minded. You seek harmony and balance in all areas of your life.' },
  { name: 'Scorpio',     symbol: '♏', range: 'Oct 23 – Nov 21', personality: 'Intense, perceptive, and determined. You dive deep beneath the surface and never shy from truth.' },
  { name: 'Sagittarius', symbol: '♐', range: 'Nov 22 – Dec 21', personality: 'Adventurous, optimistic, and philosophical. You love freedom, travel, and the pursuit of wisdom.' },
];

const CHINESE_ANIMALS = [
  { name: 'Rat',     emoji: '🐀', traits: 'Quick-witted, resourceful, and charming.' },
  { name: 'Ox',      emoji: '🐂', traits: 'Diligent, dependable, and strong-willed.' },
  { name: 'Tiger',   emoji: '🐅', traits: 'Brave, competitive, and unpredictable.' },
  { name: 'Rabbit',  emoji: '🐇', traits: 'Gentle, elegant, and alert.' },
  { name: 'Dragon',  emoji: '🐉', traits: 'Confident, intelligent, and enthusiastic.' },
  { name: 'Snake',   emoji: '🐍', traits: 'Enigmatic, intuitive, and wise.' },
  { name: 'Horse',   emoji: '🐎', traits: 'Energetic, independent, and impatient.' },
  { name: 'Goat',    emoji: '🐐', traits: 'Calm, gentle, and sympathetic.' },
  { name: 'Monkey',  emoji: '🐒', traits: 'Witty, playful, and versatile.' },
  { name: 'Rooster', emoji: '🐓', traits: 'Observant, hardworking, and courageous.' },
  { name: 'Dog',     emoji: '🐕', traits: 'Loyal, honest, and reliable.' },
  { name: 'Pig',     emoji: '🐖', traits: 'Compassionate, generous, and diligent.' },
];

function getWesternSign(month: number, day: number): WesternSign {
  if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) return WESTERN_SIGNS[0];
  if (month === 1 || (month === 2 && day <= 18)) return WESTERN_SIGNS[1];
  if (month === 2 || (month === 3 && day <= 20)) return WESTERN_SIGNS[2];
  if (month === 3 || (month === 4 && day <= 19)) return WESTERN_SIGNS[3];
  if (month === 4 || (month === 5 && day <= 20)) return WESTERN_SIGNS[4];
  if (month === 5 || (month === 6 && day <= 20)) return WESTERN_SIGNS[5];
  if (month === 6 || (month === 7 && day <= 22)) return WESTERN_SIGNS[6];
  if (month === 7 || (month === 8 && day <= 22)) return WESTERN_SIGNS[7];
  if (month === 8 || (month === 9 && day <= 22)) return WESTERN_SIGNS[8];
  if (month === 9 || (month === 10 && day <= 22)) return WESTERN_SIGNS[9];
  if (month === 10 || (month === 11 && day <= 21)) return WESTERN_SIGNS[10];
  return WESTERN_SIGNS[11];
}

function getChineseAnimal(year: number) {
  const idx = ((year - 1900) % 12 + 12) % 12;
  return CHINESE_ANIMALS[idx];
}

export function ZodiacFinder() {
  const [dob, setDob] = useState('');

  const result = (() => {
    if (!dob) return null;
    const [yearStr, monthStr, dayStr] = dob.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const day = parseInt(dayStr, 10);
    if (isNaN(year) || isNaN(month) || isNaN(day)) return null;
    return {
      western: getWesternSign(month, day),
      chinese: { ...getChineseAnimal(year), year },
    };
  })();

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
        <Star className="h-5 w-5" style={{ color: ACCENT }} />
        Zodiac Finder
      </h2>

      <div className="space-y-2">
        <label className="text-sm text-muted-foreground">Date of Birth</label>
        <input
          type="date"
          value={dob}
          onChange={e => setDob(e.target.value)}
          className="bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none transition-colors focus:border-primary w-full"
          style={{ colorScheme: 'dark' }}
        />
      </div>

      {result && (
        <div className="space-y-4">
          {/* Western Zodiac */}
          <div className="bg-muted/50 rounded-xl p-5 border border-border space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground uppercase tracking-wider">Western Zodiac</span>
            </div>
            <div className="flex items-center gap-4">
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center text-3xl shrink-0"
                style={{ backgroundColor: `rgba(168,85,247,0.15)`, border: `2px solid rgba(168,85,247,0.3)` }}
              >
                {result.western.symbol}
              </div>
              <div>
                <p className="text-foreground font-bold text-xl">{result.western.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{result.western.range}</p>
              </div>
            </div>
            <p className="text-sm text-foreground/80 leading-relaxed">{result.western.personality}</p>
          </div>

          {/* Chinese Zodiac */}
          <div className="bg-muted/50 rounded-xl p-5 border border-border space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground uppercase tracking-wider">Chinese Zodiac</span>
            </div>
            <div className="flex items-center gap-4">
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center text-3xl shrink-0"
                style={{ backgroundColor: `rgba(168,85,247,0.15)`, border: `2px solid rgba(168,85,247,0.3)` }}
              >
                {result.chinese.emoji}
              </div>
              <div>
                <p className="text-foreground font-bold text-xl">Year of the {result.chinese.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Birth year: {result.chinese.year}</p>
              </div>
            </div>
            <p className="text-sm text-foreground/80 leading-relaxed">{result.chinese.traits}</p>
          </div>
        </div>
      )}

      {!dob && (
        <div className="bg-muted/50 rounded-xl p-5 border border-border text-center text-muted-foreground text-sm">
          Enter your date of birth to discover your zodiac signs.
        </div>
      )}
    </div>
  );
}
