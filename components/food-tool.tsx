'use client';

import { useState } from 'react';
import { ChefHat, Clock, Sparkles, RotateCcw } from 'lucide-react';
import { RECIPES, Recipe } from '@/lib/recipes';

interface ScoredRecipe extends Recipe {
  score: number;
  matched: string[];
}

function matchRecipes(input: string): ScoredRecipe[] {
  const terms = input
    .toLowerCase()
    .split(/[\n,]+/)
    .map(s => s.trim())
    .filter(Boolean);

  if (!terms.length) return [];

  return RECIPES.map(recipe => {
    const recipeIngreds = recipe.ingredients.map(i => i.toLowerCase());
    const matched = recipeIngreds.filter(ri =>
      terms.some(t => ri.includes(t) || t.includes(ri))
    );
    const score = matched.length / recipeIngreds.length;
    return { ...recipe, matched, score };
  })
    .filter(r => r.matched.length >= 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

function ScoreBar({ score }: { score: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-green-500 to-emerald-400 transition-all"
          style={{ width: `${Math.round(score * 100)}%` }}
        />
      </div>
      <span className="text-xs text-gray-500 shrink-0">{Math.round(score * 100)}% match</span>
    </div>
  );
}

function RecipeCard({ recipe }: { recipe: ScoredRecipe }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 overflow-hidden">
      <button
        className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/5 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-white font-semibold">{recipe.name}</span>
            <span className={`text-xs px-1.5 py-0.5 rounded-md border ${
              recipe.difficulty === 'Easy'
                ? 'bg-green-500/10 text-green-400 border-green-500/20'
                : 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'
            }`}>{recipe.difficulty}</span>
          </div>
          <ScoreBar score={recipe.score} />
        </div>
        <div className="flex items-center gap-1.5 text-gray-500 text-xs shrink-0">
          <Clock className="h-3.5 w-3.5" />
          {recipe.time}
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-white/10 pt-3">
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Ingredients</p>
            <div className="flex flex-wrap gap-1.5">
              {recipe.ingredients.map(ing => (
                <span
                  key={ing}
                  className={`text-xs px-2 py-0.5 rounded-full border ${
                    recipe.matched.includes(ing.toLowerCase())
                      ? 'bg-green-500/15 text-green-400 border-green-500/25'
                      : 'bg-white/5 text-gray-400 border-white/10'
                  }`}
                >
                  {ing}
                </span>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Steps</p>
            <ol className="space-y-1.5">
              {recipe.steps.map((step, i) => (
                <li key={i} className="flex gap-2 text-sm text-gray-300">
                  <span className="text-orange-500 font-bold shrink-0">{i + 1}.</span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}

export function FoodTool() {
  const [input, setInput] = useState('');
  const [results, setResults] = useState<ScoredRecipe[] | null>(null);

  const handleSearch = () => {
    const found = matchRecipes(input);
    setResults(found);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-white font-semibold text-lg flex items-center gap-2">
          <ChefHat className="h-5 w-5 text-orange-400" />
          What Should I Eat?
        </h2>
        <p className="text-gray-400 text-sm mt-0.5">Enter what you have — get recipes instantly</p>
      </div>

      <div className="space-y-3">
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder={'eggs, rice, garlic, soy sauce, butter...'}
          rows={3}
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder:text-gray-500 text-sm resize-none focus:outline-none focus:border-orange-500/50 transition-colors"
        />
        <div className="flex gap-2">
          <button
            onClick={handleSearch}
            disabled={!input.trim()}
            className="flex-1 flex items-center justify-center gap-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-medium rounded-lg py-2.5 text-sm transition-colors"
          >
            <Sparkles className="h-4 w-4" />
            Find Recipes
          </button>
          {results !== null && (
            <button
              onClick={() => { setInput(''); setResults(null); }}
              className="px-3 rounded-lg border border-white/10 text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {results !== null && (
        <div className="space-y-3">
          {results.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <ChefHat className="h-10 w-10 mx-auto mb-2 opacity-30" />
              <p>No recipes found. Try adding more common ingredients.</p>
            </div>
          ) : (
            <>
              <p className="text-xs text-gray-500">{results.length} recipe{results.length > 1 ? 's' : ''} found — tap to expand</p>
              {results.map(r => <RecipeCard key={r.name} recipe={r} />)}
            </>
          )}
        </div>
      )}
    </div>
  );
}
