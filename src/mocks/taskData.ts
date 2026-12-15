export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  assignedDate: string;
  deadline: string;
  status: "in-progress" | "completed" | "pending" | "overdue";
  priority: "high" | "medium" | "low";
  progress: number;
  checklist: ChecklistItem[];
  notes: string;
}

export const tasks: Task[] = [
  {
    id: "1",
    title: "Review contract for Acme Corp",
    description: "Review and analyze the contract for Acme Corporation focusing on liability clauses and payment terms.",
    assignedDate: "2026-02-28",
    deadline: "2026-03-08",
    status: "in-progress",
    priority: "high",
    progress: 45,
    checklist: [
      { id: "c1", text: "Review documents", completed: true },
      { id: "c2", text: "Prepare report", completed: false },
      { id: "c3", text: "Send to client", completed: false },
    ],
    notes: "Coordinate with legal team before sending",
  },
  {
    id: "2",
    title: "Prepare defense memorandum for Case #4521",
    description: "Prepare defense memorandum for commercial case filed at the District Commercial Court.",
    assignedDate: "2026-02-25",
    deadline: "2026-03-04",
    status: "overdue",
    priority: "high",
    progress: 70,
    checklist: [
      { id: "c4", text: "Gather evidence", completed: true },
      { id: "c5", text: "Write memorandum", completed: true },
      { id: "c6", text: "Partner review", completed: false },
      { id: "c7", text: "File memorandum", completed: false },
    ],
    notes: "Court hearing is on Sunday",
  },
  {
    id: "3",
    title: "Update client information - Pinnacle LLC",
    description: "Update all data and documents for Pinnacle LLC in the system.",
    assignedDate: "2026-03-01",
    deadline: "2026-03-10",
    status: "pending",
    priority: "low",
    progress: 10,
    checklist: [
      { id: "c8", text: "Request documents from client", completed: true },
      { id: "c9", text: "Update system records", completed: false },
    ],
    notes: "",
  },
  {
    id: "4",
    title: "Draft official letter to State Bar",
    description: "Prepare official letter to State Bar regarding judgment execution request.",
    assignedDate: "2026-02-20",
    deadline: "2026-02-27",
    status: "completed",
    priority: "medium",
    progress: 100,
    checklist: [
      { id: "c10", text: "Write draft", completed: true },
      { id: "c11", text: "Review draft", completed: true },
      { id: "c12", text: "Send letter", completed: true },
    ],
    notes: "Successfully sent on schedule",
  },
  {
    id: "5",
    title: "Attend court hearing - partnership dispute",
    description: "Attend hearing for partnership dispute case at the Labor Court.",
    assignedDate: "2026-03-02",
    deadline: "2026-03-05",
    status: "in-progress",
    priority: "medium",
    progress: 30,
    checklist: [
      { id: "c13", text: "Prepare case file", completed: true },
      { id: "c14", text: "Attend hearing", completed: false },
      { id: "c15", text: "Document hearing", completed: false },
    ],
    notes: "Hearing at 10:00 AM sharp",
  },
  {
    id: "6",
    title: "Draft settlement agreement",
    description: "Prepare settlement agreement for negotiated resolution between parties.",
    assignedDate: "2026-02-24",
    deadline: "2026-03-06",
    status: "in-progress",
    priority: "high",
    progress: 55,
    checklist: [
      { id: "c16", text: "Review negotiation terms", completed: true },
      { id: "c17", text: "Draft agreement", completed: false },
      { id: "c18", text: "Client approval", completed: false },
    ],
    notes: "Both parties need final sign-off",
  },
  {
    id: "7",
    title: "Research case law precedents",
    description: "Research and compile relevant case law precedents for upcoming litigation.",
    assignedDate: "2026-03-03",
    deadline: "2026-03-09",
    status: "pending",
    priority: "medium",
    progress: 0,
    checklist: [
      { id: "c19", text: "Search legal databases", completed: false },
      { id: "c20", text: "Compile findings", completed: false },
      { id: "c21", text: "Create memo", completed: false },
    ],
    notes: "Priority statutes from last 5 years",
  },
  {
    id: "8",
    title: "Client meeting - quarterly review",
    description: "Quarterly business review meeting with senior corporate client.",
    assignedDate: "2026-02-28",
    deadline: "2026-03-11",
    status: "pending",
    priority: "low",
    progress: 0,
    checklist: [
      { id: "c22", text: "Prepare agenda", completed: false },
      { id: "c23", text: "Schedule meeting", completed: false },
      { id: "c24", text: "Conduct meeting", completed: false },
    ],
    notes: "Review Q4 performance and Q1 projections",
  },
];

export function getStatusColor(status: Task["status"]): string {
  switch (status) {
    case "completed":
      return "bg-[#2E7D5B]/10 text-[#2E7D5B]";
    case "in-progress":
      return "bg-[#C6A85E]/10 text-[#C6A85E]";
    case "pending":
      return "bg-[#6F6F6F]/10 text-[#6F6F6F]";
    case "overdue":
      return "bg-[#D84545]/10 text-[#D84545]";
    default:
      return "bg-[#6F6F6F]/10 text-[#6F6F6F]";
  }
}

export function getPriorityColor(priority: Task["priority"]): string {
  switch (priority) {
    case "high":
      return "bg-[#D84545]";
    case "medium":
      return "bg-[#C6A85E]";
    case "low":
      return "bg-[#6F6F6F]";
    default:
      return "bg-[#6F6F6F]";
  }
}

export function getStatusLabel(status: Task["status"], isArabic?: boolean): string {
  const labels: Record<Task["status"], { en: string; ar: string }> = {
    "in-progress": { en: "In Progress", ar: "قيد التنفيذ" },
    completed: { en: "Completed", ar: "مكتملة" },
    pending: { en: "Pending", ar: "معلقة" },
    overdue: { en: "Overdue", ar: "متأخرة" },
  };
  return isArabic ? labels[status].ar : labels[status].en;
}

export function getPriorityLabel(priority: Task["priority"], isArabic?: boolean): string {
  const labels: Record<Task["priority"], { en: string; ar: string }> = {
    high: { en: "High", ar: "عالية" },
    medium: { en: "Medium", ar: "متوسطة" },
    low: { en: "Low", ar: "منخفضة" },
  };
  return isArabic ? labels[priority].ar : labels[priority].en;
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  const date = new Date(dateStr + "T00:00:00Z");
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
