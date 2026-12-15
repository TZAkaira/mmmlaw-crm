/**
 * ResolveIntakeMatchesModal Component
 * 
 * Modal for INTERNAL ADMIN to review and resolve detected matching intakes
 * Allows comparison of intakes and decision on which to accept/reject/merge
 */

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { IntakeRequest } from '@/shared/hooks/useIntakeQueries';
import {
  AlertCircle,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
} from 'lucide-react';

interface IntakeMatch {
  primary: IntakeRequest;
  duplicates: IntakeRequest[];
  confidenceScore: number;
  matchReasons: string[];
}

interface ResolveIntakeMatchesModalProps {
  matches: IntakeMatch | null;
  isOpen: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onResolve: (action: 'merge' | 'separate', primaryId: string, otherIds?: string[]) => void;
}

export function ResolveIntakeMatchesModal({
  matches,
  isOpen,
  isLoading = false,
  onClose,
  onResolve,
}: ResolveIntakeMatchesModalProps) {
  const [expandedDetails, setExpandedDetails] = useState<{ [key: string]: boolean }>({});
  const [showReasons, setShowReasons] = useState(false);
  const [selectedAction, setSelectedAction] = useState<'merge' | 'separate' | null>(null);

  if (!matches) return null;

  const { primary, duplicates, confidenceScore, matchReasons } = matches;

  const toggleDetails = (intakeId: string) => {
    setExpandedDetails((prev) => ({
      ...prev,
      [intakeId]: !prev[intakeId],
    }));
  };

  const handleResolve = () => {
    if (!selectedAction) return;
    const otherIds = duplicates.map((d) => d.id);
    onResolve(selectedAction, primary.id, otherIds);
  };

  const getConfidenceColor = () => {
    if (confidenceScore >= 0.9) return 'bg-red-100 border-red-300';
    if (confidenceScore >= 0.75) return 'bg-orange-100 border-orange-300';
    return 'bg-yellow-100 border-yellow-300';
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review Matching Intakes</DialogTitle>
          <DialogDescription>
            System detected {duplicates.length} potential duplicate{duplicates.length !== 1 ? 's' : ''}. Review and resolve.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Confidence Summary */}
          <div className={`border-2 rounded-lg p-4 ${getConfidenceColor()}`}>
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-sm mb-2">Match Confidence: {(confidenceScore * 100).toFixed(0)}%</p>
                <div className="flex gap-2 mb-3">
                  {confidenceScore >= 0.9 && (
                    <Badge variant="destructive" className="text-xs">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      Very High
                    </Badge>
                  )}
                  {confidenceScore >= 0.75 && confidenceScore < 0.9 && (
                    <Badge variant="secondary" className="text-xs">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      High
                    </Badge>
                  )}
                  {confidenceScore < 0.75 && (
                    <Badge variant="outline" className="text-xs">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      Moderate
                    </Badge>
                  )}
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowReasons(!showReasons)}
                className="text-xs"
              >
                {showReasons ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showReasons ? 'Hide' : 'Show'} Reasons
              </Button>
            </div>

            {showReasons && (
              <div className="mt-3 pt-3 border-t text-sm space-y-1">
                {matchReasons.map((reason, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <span>{reason}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Primary Intake */}
          <div>
            <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
              <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-bold">PRIMARY</span>
              {primary.caseType}
            </h3>
            <div className="border rounded-lg p-3 bg-blue-50 space-y-2">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <span className="text-gray-600">Client:</span>
                  <p className="font-medium">{primary.client.fullName}</p>
                </div>
                <div>
                  <span className="text-gray-600">Email:</span>
                  <p className="font-medium">{primary.client.email}</p>
                </div>
                <div>
                  <span className="text-gray-600">Phone:</span>
                  <p className="font-medium">{primary.client.phone || 'N/A'}</p>
                </div>
                <div>
                  <span className="text-gray-600">Submitted:</span>
                  <p className="font-medium">{new Date(primary.createdAt).toLocaleDateString()}</p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => toggleDetails(primary.id)}
                className="w-full mt-2 text-xs"
              >
                {expandedDetails[primary.id] ? (
                  <>
                    <ChevronUp className="w-4 h-4 mr-1" /> Hide Details
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4 mr-1" /> Show Full Details
                  </>
                )}
              </Button>
              {expandedDetails[primary.id] && (
                <div className="mt-3 pt-3 border-t text-sm bg-white p-2 rounded text-gray-700 max-h-32 overflow-y-auto">
                  <p className="whitespace-pre-wrap break-words">{primary.description}</p>
                </div>
              )}
            </div>
          </div>

          {/* Duplicate Intakes */}
          <div>
            <h3 className="text-sm font-semibold mb-2">
              Potential Duplicate{duplicates.length !== 1 ? 's' : ''} ({duplicates.length})
            </h3>
            <div className="space-y-2">
              {duplicates.map((duplicate, idx) => (
                <div key={duplicate.id} className="border rounded-lg p-3 bg-orange-50">
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="text-sm font-semibold flex items-center gap-2">
                      <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded text-xs font-bold">
                        #{idx + 1}
                      </span>
                      {duplicate.caseType}
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <span className="text-gray-600">Client:</span>
                      <p className="font-medium">{duplicate.client.fullName}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">Email:</span>
                      <p className="font-medium">{duplicate.client.email}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">Phone:</span>
                      <p className="font-medium">{duplicate.client.phone || 'N/A'}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">Submitted:</span>
                      <p className="font-medium">{new Date(duplicate.createdAt).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleDetails(duplicate.id)}
                    className="w-full mt-2 text-xs"
                  >
                    {expandedDetails[duplicate.id] ? (
                      <>
                        <ChevronUp className="w-4 h-4 mr-1" /> Hide Details
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-4 h-4 mr-1" /> Show Full Details
                      </>
                    )}
                  </Button>
                  {expandedDetails[duplicate.id] && (
                    <div className="mt-3 pt-3 border-t text-sm bg-white p-2 rounded text-gray-700 max-h-32 overflow-y-auto">
                      <p className="whitespace-pre-wrap break-words">{duplicate.description}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Action Selection */}
          <div className="bg-gray-50 rounded-lg p-4 border">
            <p className="text-sm font-semibold mb-3">What would you like to do?</p>
            <div className="space-y-2">
              <label className="flex items-center gap-3 cursor-pointer p-2 rounded hover:bg-white">
                <input
                  type="radio"
                  name="action"
                  value="merge"
                  checked={selectedAction === 'merge'}
                  onChange={() => setSelectedAction('merge')}
                  className="cursor-pointer"
                />
                <div>
                  <p className="text-sm font-medium">Merge Intakes</p>
                  <p className="text-xs text-gray-600">Keep primary, archive duplicates as linked</p>
                </div>
              </label>
              <label className="flex items-center gap-3 cursor-pointer p-2 rounded hover:bg-white">
                <input
                  type="radio"
                  name="action"
                  value="separate"
                  checked={selectedAction === 'separate'}
                  onChange={() => setSelectedAction('separate')}
                  className="cursor-pointer"
                />
                <div>
                  <p className="text-sm font-medium">Keep Separate</p>
                  <p className="text-xs text-gray-600">These are different intakes, process individually</p>
                </div>
              </label>
            </div>
          </div>
        </div>

        <DialogFooter className="flex gap-2">
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            onClick={handleResolve}
            disabled={!selectedAction || isLoading}
            className="bg-green-600 hover:bg-green-700"
          >
            {isLoading ? 'Resolving...' : 'Resolve'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
