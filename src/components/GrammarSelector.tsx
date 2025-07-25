'use client';

import { useState } from 'react';
import { grammarPoints, GrammarPoint, JLPTLevel } from '@/data/grammarPoints';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';

interface GrammarSelectorProps {
  selectedGrammarPoints: string[];
  onSelectionChange: (grammarPointIds: string[]) => void;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GrammarSelector({
  selectedGrammarPoints,
  onSelectionChange,
  isOpen,
  onOpenChange,
}: GrammarSelectorProps) {
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel | 'all'>('all');

  const filteredGrammarPoints = selectedLevel === 'all' 
    ? grammarPoints 
    : grammarPoints.filter(gp => gp.jlptLevel === selectedLevel);

  const groupedByLevel = filteredGrammarPoints.reduce((acc, gp) => {
    if (!acc[gp.jlptLevel]) {
      acc[gp.jlptLevel] = [];
    }
    acc[gp.jlptLevel].push(gp);
    return acc;
  }, {} as Record<JLPTLevel, GrammarPoint[]>);

  const handleGrammarPointToggle = (grammarPointId: string) => {
    const isSelected = selectedGrammarPoints.includes(grammarPointId);
    if (isSelected) {
      onSelectionChange(selectedGrammarPoints.filter(id => id !== grammarPointId));
    } else {
      onSelectionChange([...selectedGrammarPoints, grammarPointId]);
    }
  };

  const clearSelection = () => {
    onSelectionChange([]);
  };

  const selectByLevel = (level: JLPTLevel) => {
    const levelGrammarPoints = grammarPoints
      .filter(gp => gp.jlptLevel === level)
      .map(gp => gp.id);
    onSelectionChange(levelGrammarPoints);
  };

  return (
    <>
      <Button
        variant="outline"
        onClick={() => onOpenChange(true)}
        className="text-sm bg-white/80 dark:bg-gray-800/80 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all duration-200 shadow-sm hover:shadow-md text-gray-700 dark:text-gray-300"
      >
        {selectedGrammarPoints.length > 0 
          ? `${selectedGrammarPoints.length} grammar points selected`
          : 'Choose grammar points'
        }
      </Button>

      {/* Modal Overlay */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">Select Grammar Points</h3>
              <button
                onClick={() => onOpenChange(false)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500 dark:text-gray-400" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-4 overflow-y-auto max-h-[60vh]">
              {/* Action Buttons */}
              <div className="flex justify-between items-center">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={clearSelection}
                  className="bg-white/80 dark:bg-gray-700/80 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition-all duration-200 text-gray-700 dark:text-gray-300"
                >
                  Clear All
                </Button>
                <div className="text-sm text-gray-600 dark:text-gray-400">
                  {selectedGrammarPoints.length} selected
                </div>
              </div>

              {/* JLPT Level Filter */}
              <div className="flex gap-2 flex-wrap">
                <Button
                  variant={selectedLevel === 'all' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedLevel('all')}
                  className={selectedLevel === 'all' 
                    ? "bg-blue-600 hover:bg-blue-700 text-white shadow-md transition-all duration-200" 
                    : "bg-gray-50/80 dark:bg-gray-700/80 border-gray-200 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-600 transition-all duration-200 text-gray-700 dark:text-gray-300"
                  }
                >
                  All Levels
                </Button>
                {(['N5', 'N4', 'N3', 'N2', 'N1'] as JLPTLevel[]).map(level => (
                  <Button
                    key={level}
                    variant={selectedLevel === level ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedLevel(level)}
                    className={selectedLevel === level 
                      ? "bg-blue-600 hover:bg-blue-700 text-white shadow-md transition-all duration-200" 
                      : "bg-gray-50/80 dark:bg-gray-700/80 border-gray-200 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-600 transition-all duration-200 text-gray-700 dark:text-gray-300"
                    }
                  >
                    {level}
                  </Button>
                ))}
              </div>

              {/* Grammar Points List */}
              <div className="space-y-4">
                {Object.entries(groupedByLevel).map(([level, points]) => (
                  <div key={level} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-medium text-gray-600 dark:text-gray-400">{level}</h4>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => selectByLevel(level as JLPTLevel)}
                        className="text-xs hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-all duration-200 text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                      >
                        Select All {level}
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {points.map(gp => (
                        <label
                          key={gp.id}
                          className="flex items-center gap-3 text-sm cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/30 rounded-lg p-3 transition-all duration-200 border border-transparent hover:border-gray-200 dark:hover:border-gray-600"
                        >
                          <input
                            type="checkbox"
                            checked={selectedGrammarPoints.includes(gp.id)}
                            onChange={() => handleGrammarPointToggle(gp.id)}
                            className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 dark:focus:ring-blue-600 dark:ring-offset-gray-800 focus:ring-2 dark:bg-gray-700 dark:border-gray-600"
                          />
                          <div className="flex-1">
                            <div className="font-medium text-gray-800 dark:text-gray-200">{gp.name}</div>
                            <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">{gp.description}</div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end gap-3 p-6 border-t border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-700/50">
              <Button 
                variant="outline" 
                onClick={() => onOpenChange(false)}
                className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all duration-200 text-gray-700 dark:text-gray-300"
              >
                Cancel
              </Button>
              <Button 
                onClick={() => onOpenChange(false)}
                className="bg-blue-600 hover:bg-blue-700 text-white shadow-md transition-all duration-200"
              >
                Done ({selectedGrammarPoints.length} selected)
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}