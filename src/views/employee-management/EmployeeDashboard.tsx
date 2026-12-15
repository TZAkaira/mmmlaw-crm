import { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../shared/lib/useApi';
import { enumLabel } from '@/shared/lib/enumLabel';
import { Button } from '../../shared/ui/button';
import { Badge } from '../../shared/ui/badge';
import { Checkbox } from '../../shared/ui/checkbox';
import CompleteTaskModal from '@/views/common/modals/CompleteTaskModal';
import { getCaseCollectionPath } from '@/shared/lib/caseEndpoints';

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] as const },
  },
};

// ============================================================================
// Employee Dashboard - Task Execution & Case Progress
// ============================================================================

interface EmployeeTask {
  id: string;
  title: string;
  description: string;
  caseId: string;
  caseNumber: string;
  caseName: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
  dueDate: string;
  assignedAt: string;
  completedAt?: string;
}

interface CaseProgress {
  id: string;
  caseNumber: string;
  caseName: string;
  description: string;
  totalTasks: number;
  completedTasks: number;
  progressPercentage: number;
  assignedEmployees: Array<{ id: string; name: string; role: string }>;
}

/**
 * Employee Dashboard - Task Management
 * Shows assigned tasks and case progress tracking
 */
export function EmployeeDashboard() {
  const [activeTab, setActiveTab] = useState<'tasks' | 'progress'>('tasks');

  return (
    <div className="w-full bg-[#F7F3EE] min-h-screen p-8">
      <motion.div variants={containerVariants} initial="hidden" animate="show" className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <motion.div variants={itemVariants} className="space-y-2">
          <h1 className="text-[32px] font-medium text-[#1C1C1C]">My Work</h1>
          <p className="text-[14px] text-[#9A9A9A]">Manage your assigned tasks and track case progress</p>
        </motion.div>

        {/* Tabs */}
        <motion.div variants={itemVariants} className="flex gap-8 border-b border-[#E8E1D8]">
          <button
            onClick={() => setActiveTab('tasks')}
            className={`py-3 text-[14px] font-medium transition-all ${
              activeTab === 'tasks'
                ? 'text-[#0F3B2E] border-b-2 border-[#C6A85E]'
                : 'text-[#9A9A9A] hover:text-[#1C1C1C]'
            }`}
          >
            My Tasks
          </button>
          <button
            onClick={() => setActiveTab('progress')}
            className={`py-3 text-[14px] font-medium transition-all ${
              activeTab === 'progress'
                ? 'text-[#0F3B2E] border-b-2 border-[#C6A85E]'
                : 'text-[#9A9A9A] hover:text-[#1C1C1C]'
            }`}
          >
            Case Progress
          </button>
        </motion.div>

        {/* Content */}
        {activeTab === 'tasks' && <EmployeeTaskList />}
        {activeTab === 'progress' && <CaseProgressTracker />}
      </motion.div>
    </div>
  );
}

// ============================================================================
// Task List Section
// ============================================================================

/**
 * List of all assigned tasks with completion tracking
 */
function EmployeeTaskList() {
  const { get } = useApi();

  // Fetch real tasks from API
  const { data: tasksResponse } = useQuery({
    queryKey: ['employee-tasks'],
    queryFn: async () => {
      try {
        return await get('/tasks');
      } catch (err) {
        console.error('Failed to fetch tasks:', err);
        return { data: [] };
      }
    },
    staleTime: 1 * 60 * 1000,
    refetchInterval: 1 * 60 * 1000,
  });

  const tasks: EmployeeTask[] = tasksResponse?.data || [];

  const [selectedTask, setSelectedTask] = useState<EmployeeTask | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);

  const todoCount = tasks.filter((t) => t.status === 'TODO').length;
  const inProgressCount = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
  const completedCount = tasks.filter((t) => t.status === 'COMPLETED').length;

  const handleCompleteTask = (task: EmployeeTask) => {
    setSelectedTask(task);
    setCompletionNotes('');
    setShowCompleteDialog(true);
  };

  const handleConfirmCompletion = async () => {
    if (!selectedTask) return;

    try {
      // TODO: Call API to mark task as complete
      // await completeTask(selectedTask.id, { notes: completionNotes });
      setShowCompleteDialog(false);
      setSelectedTask(null);
    } catch (err) {
      console.error('Error completing task:', err);
    }
  };

  return (
    <>
      <motion.div variants={containerVariants} initial="hidden" animate="show" className="space-y-8">
      {/* Stats */}
      <motion.div variants={itemVariants} className="grid grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[13px] text-[#9A9A9A] mb-2">To Do</p>
              <p className="text-[28px] font-medium text-[#0F3B2E]">{todoCount}</p>
            </div>
            <Clock className="w-10 h-10 text-[#C6A85E]/30" />
          </div>
        </div>
        <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[13px] text-[#9A9A9A] mb-2">In Progress</p>
              <p className="text-[28px] font-medium text-[#C6A85E]">{inProgressCount}</p>
            </div>
            <AlertCircle className="w-10 h-10 text-[#C6A85E]/30" />
          </div>
        </div>
        <div className="bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-[#E8E1D8]/40 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[13px] text-[#9A9A9A] mb-2">Completed</p>
              <p className="text-[28px] font-medium text-[#2E7D5B]">{completedCount}</p>
            </div>
            <CheckCircle2 className="w-10 h-10 text-[#2E7D5B]/30" />
          </div>
        </div>
      </motion.div>

      {/* Task Groups */}
      <motion.div variants={itemVariants} className="space-y-6">
        {/* To Do */}
        {todoCount > 0 && (
          <div>
            <h3 className="text-[16px] font-medium text-[#1C1C1C] mb-4">To Do ({todoCount})</h3>
            <div className="space-y-3">
              {tasks
                .filter((t) => t.status === 'TODO')
                .map((task) => (
                  <TaskCard key={task.id} task={task} />
                ))}
            </div>
          </div>
        )}

        {/* In Progress */}
        {inProgressCount > 0 && (
          <div>
            <h3 className="text-[16px] font-medium text-[#1C1C1C] mb-4">In Progress ({inProgressCount})</h3>
            <div className="space-y-3">
              {tasks
                .filter((t) => t.status === 'IN_PROGRESS')
                .map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onComplete={() => handleCompleteTask(task)}
                  />
                ))}
            </div>
          </div>
        )}

        {/* Completed */}
        {completedCount > 0 && (
          <div>
            <h3 className="text-[16px] font-medium text-[#9A9A9A] mb-4">Completed ({completedCount})</h3>
            <div className="space-y-3">
              {tasks
                .filter((t) => t.status === 'COMPLETED')
                .map((task) => (
                  <TaskCard key={task.id} task={task} disabled />
                ))}
            </div>
          </div>
        )}
      </motion.div>
      </motion.div>

      {/* Complete Task Modal */}
      <CompleteTaskModal
        isOpen={showCompleteDialog}
        onClose={() => setShowCompleteDialog(false)}
        selectedTask={selectedTask}
        completionNotes={completionNotes}
        setCompletionNotes={setCompletionNotes}
        onConfirm={handleConfirmCompletion}
        isLoading={false}
      />
    </>
  );
}

// ============================================================================
// Task Card Component
// ============================================================================

interface TaskCardProps {
  task: EmployeeTask;
  onComplete?: () => void;
  disabled?: boolean;
}

function TaskCard({ task, onComplete, disabled }: TaskCardProps) {
  const isOverdue = new Date(task.dueDate) < new Date() && task.status !== 'COMPLETED';

  return (
    <div
      className={`rounded-lg border p-4 transition ${
        disabled
          ? 'bg-gray-50'
          : isOverdue
            ? 'border-red-300 bg-red-50'
            : 'bg-white hover:shadow-md'
      }`}
    >
      <div className="flex items-start gap-4">
        {/* Checkbox */}
        {!disabled && (
          <Checkbox
            checked={task.status === 'COMPLETED'}
            onCheckedChange={() => onComplete?.()}
            className="mt-1"
          />
        )}

        {/* Task Info */}
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h4 className={`font-semibold ${disabled ? 'line-through text-gray-500' : ''}`}>
              {task.title}
            </h4>
            {isOverdue && <Badge variant="destructive">Overdue</Badge>}
          </div>

          <p className="text-sm text-gray-600 mb-2">{task.description}</p>

          <div className="flex gap-4 text-xs text-gray-500">
            <span>📋 {task.caseNumber}</span>
            <span>📅 Due {new Date(task.dueDate).toLocaleDateString()}</span>
            <Badge
              variant="outline"
              className={
                task.priority === 'HIGH'
                  ? 'border-red-300 text-red-700'
                  : task.priority === 'MEDIUM'
                    ? 'border-orange-300 text-orange-700'
                    : ''
              }
            >
              {enumLabel('priority', task.priority)}
            </Badge>
          </div>
        </div>

        {/* Complete Button */}
        {!disabled && task.status !== 'COMPLETED' && (
          <Button
            onClick={onComplete}
            size="sm"
            className="ml-auto bg-green-600 hover:bg-green-700"
          >
            Complete
          </Button>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Case Progress Tracker
// ============================================================================

/**
 * Shows case progress with task completion percentages
 */
function CaseProgressTracker() {
  const { get } = useApi();

  // Fetch real case progress from API
  const { data: casesResponse } = useQuery({
    queryKey: ['case-progress'],
    queryFn: async () => {
      try {
        return await get(getCaseCollectionPath('EMPLOYEE'));
      } catch (err) {
        console.error('Failed to fetch cases:', err);
        return { data: [] };
      }
    },
    staleTime: 2 * 60 * 1000,
    refetchInterval: 2 * 60 * 1000,
  });

  const cases: CaseProgress[] = casesResponse?.data || [];

  return (
    <div className="space-y-4">
      {cases.map((caseItem) => (
        <div key={caseItem.id} className="rounded-lg border bg-white p-6">
          {/* Case Header */}
          <div className="mb-4 flex items-start justify-between">
            <div>
              <h3 className="text-lg font-semibold">{caseItem.caseName}</h3>
              <p className="text-sm text-gray-600">{caseItem.caseNumber}</p>
            </div>
            {caseItem.progressPercentage === 100 && (
              <Badge className="bg-green-600">✓ Complete</Badge>
            )}
          </div>

          {/* Description */}
          <p className="text-sm text-gray-600 mb-4">{caseItem.description}</p>

          {/* Progress Bar */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Task Progress</span>
              <span className="text-sm font-bold">
                {caseItem.completedTasks} / {caseItem.totalTasks}
              </span>
            </div>
            <div className="h-3 rounded-full bg-gray-200 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  caseItem.progressPercentage === 100
                    ? 'bg-green-600'
                    : caseItem.progressPercentage > 75
                      ? 'bg-green-500'
                      : caseItem.progressPercentage > 50
                        ? 'bg-blue-500'
                        : 'bg-orange-500'
                }`}
                style={{ width: `${caseItem.progressPercentage}%` }}
              />
            </div>
            <p className="text-sm text-gray-600 mt-1">
              {caseItem.progressPercentage}% complete
            </p>
          </div>

          {/* Team Members */}
          <div>
            <p className="text-xs font-medium text-gray-600 mb-2">Team Members:</p>
            <div className="flex gap-2">
              {caseItem.assignedEmployees.map((emp) => (
                <Badge key={emp.id} variant="outline">
                  {emp.name}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default EmployeeDashboard;
