/**
 * ViewCaseDetailsModal Component
 * 
 * Read-only modal for viewing full case details
 * Accessible from various parts of the application
 * Shows case info, status timeline, documents, and related tasks
 */

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { FileText, Clock, CheckCircle2, ChevronDown, ChevronUp, Download } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

interface CaseDocument {
  id: string;
  name: string;
  size: string;
  uploadedAt: string;
  type: string;
}

interface CaseStatusEvent {
  id: string;
  status: string;
  timestamp: string;
  updatedBy: string;
  notes?: string;
}

interface RelatedTask {
  id: string;
  title: string;
  status: 'pending' | 'in-progress' | 'completed';
  dueDate: string;
  assignedTo: string;
}

interface Case {
  id: string;
  caseNumber: string;
  caseType: string;
  status: 'open' | 'in-progress' | 'on-hold' | 'closed' | 'archived';
  description: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  createdAt: string;
  updatedAt: string;
  assignedTo: string;
  documents?: CaseDocument[];
  statusHistory?: CaseStatusEvent[];
  relatedTasks?: RelatedTask[];
}

interface ViewCaseDetailsModalProps {
  case: Case | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (caseId: string) => void;
  onDownloadDocument?: (documentId: string) => void;
}

export function ViewCaseDetailsModal({
  case: caseData,
  isOpen,
  onClose,
  onEdit,
  onDownloadDocument,
}: ViewCaseDetailsModalProps) {
  const [expandedDocuments, setExpandedDocuments] = useState<{ [key: string]: boolean }>({});

  if (!caseData) return null;

  const getStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      open: 'bg-blue-100 text-blue-800',
      'in-progress': 'bg-yellow-100 text-yellow-800',
      'on-hold': 'bg-orange-100 text-orange-800',
      closed: 'bg-green-100 text-green-800',
      archived: 'bg-gray-100 text-gray-800',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const getTaskStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      pending: 'bg-gray-100 text-gray-800',
      'in-progress': 'bg-blue-100 text-blue-800',
      completed: 'bg-green-100 text-green-800',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const toggleDocumentExpand = (docId: string) => {
    setExpandedDocuments((prev) => ({
      ...prev,
      [docId]: !prev[docId],
    }));
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between pr-4">
            <div>
              <p className="text-xs text-gray-500 font-normal mb-1">Case #{caseData.caseNumber}</p>
              <p>{caseData.caseType}</p>
            </div>
            <Badge className={getStatusColor(caseData.status)}>{caseData.status}</Badge>
          </DialogTitle>
          <DialogDescription>
            {caseData.clientName} • Assigned to {caseData.assignedTo}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="overview" className="w-full mt-4">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="timeline">Timeline</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
            <TabsTrigger value="tasks">Tasks</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {/* Case Info */}
              <div>
                <h3 className="text-sm font-semibold mb-3">Case Information</h3>
                <div className="space-y-3 text-sm">
                  <div>
                    <span className="text-gray-600">Case Number:</span>
                    <p className="font-medium">{caseData.caseNumber}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Type:</span>
                    <p className="font-medium">{caseData.caseType}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Status:</span>
                    <p className="font-medium">{caseData.status}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Created:</span>
                    <p className="font-medium">
                      {new Date(caseData.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-600">Updated:</span>
                    <p className="font-medium">
                      {formatDistanceToNow(new Date(caseData.updatedAt), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              </div>

              {/* Client Info */}
              <div>
                <h3 className="text-sm font-semibold mb-3">Client Information</h3>
                <div className="space-y-3 text-sm">
                  <div>
                    <span className="text-gray-600">Name:</span>
                    <p className="font-medium">{caseData.clientName}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Email:</span>
                    <p className="font-medium break-all">{caseData.clientEmail}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Phone:</span>
                    <p className="font-medium">{caseData.clientPhone || 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Assigned To:</span>
                    <p className="font-medium">{caseData.assignedTo}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="border-t pt-4">
              <h3 className="text-sm font-semibold mb-2">Description</h3>
              <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded whitespace-pre-wrap">
                {caseData.description}
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 pt-2 border-t">
              {onEdit && (
                <Button
                  onClick={() => onEdit(caseData.id)}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  Edit Case
                </Button>
              )}
              <Button variant="outline">Contact Client</Button>
            </div>
          </TabsContent>

          {/* Timeline Tab */}
          <TabsContent value="timeline" className="space-y-4">
            <div className="space-y-4">
              {caseData.statusHistory && caseData.statusHistory.length > 0 ? (
                caseData.statusHistory.map((event, idx) => (
                  <div key={event.id} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <CheckCircle2 className="w-5 h-5 text-green-600" />
                      {idx !== caseData.statusHistory!.length - 1 && (
                        <div className="w-0.5 h-12 bg-gray-200 mt-2" />
                      )}
                    </div>
                    <div className="pb-4">
                      <p className="font-semibold text-sm">{event.status}</p>
                      <p className="text-xs text-gray-600">
                        {new Date(event.timestamp).toLocaleString()} • by {event.updatedBy}
                      </p>
                      {event.notes && <p className="text-sm mt-1 text-gray-700">{event.notes}</p>}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-gray-500">No status history available</p>
              )}
            </div>
          </TabsContent>

          {/* Documents Tab */}
          <TabsContent value="documents" className="space-y-3">
            {caseData.documents && caseData.documents.length > 0 ? (
              caseData.documents.map((doc) => (
                <div key={doc.id} className="border rounded-lg p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 flex-1">
                      <FileText className="w-4 h-4 text-gray-600" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{doc.name}</p>
                        <p className="text-xs text-gray-600">
                          {doc.size} • {formatDistanceToNow(new Date(doc.uploadedAt), { addSuffix: true })}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onDownloadDocument?.(doc.id)}
                      className="flex-shrink-0"
                    >
                      <Download className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-gray-500">No documents attached</p>
            )}
          </TabsContent>

          {/* Tasks Tab */}
          <TabsContent value="tasks" className="space-y-3">
            {caseData.relatedTasks && caseData.relatedTasks.length > 0 ? (
              caseData.relatedTasks.map((task) => (
                <div key={task.id} className="border rounded-lg p-3">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <p className="text-sm font-medium">{task.title}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge className={getTaskStatusColor(task.status)} variant="secondary">
                          {task.status}
                        </Badge>
                        <span className="text-xs text-gray-600">
                          Due {new Date(task.dueDate).toLocaleDateString()}
                        </span>
                        <span className="text-xs text-gray-600">• {task.assignedTo}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-gray-500">No tasks assigned</p>
            )}
          </TabsContent>
        </Tabs>

        <div className="flex gap-2 pt-4 border-t">
          <Button variant="outline" onClick={onClose} className="flex-1">
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
