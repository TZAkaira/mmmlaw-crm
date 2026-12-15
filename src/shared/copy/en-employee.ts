export const enEmployee = {
  locale: "en",
  direction: "ltr",
  workspace: {
    navigation: [
      { id: "/workspace", label: "Dashboard" },
      { id: "/workspace/tasks", label: "My Tasks" },
      { id: "/workspace/calendar", label: "Calendar" },
      { id: "/workspace/profile", label: "Profile" },
    ],
    pageTitles: {
      "/workspace": "Dashboard",
      "/workspace/tasks": "My Tasks",
      "/workspace/task/:id": "Task Details",
      "/workspace/calendar": "Task Calendar",
      "/workspace/profile": "Profile",
    },
  },
  tasks: {
    title: "All Tasks",
    searchPlaceholder: "Search tasks...",
    noResults: "No tasks found",
    labels: {
      assignedDate: "Assigned Date",
      deadline: "Deadline",
      priority: "Priority",
      progress: "Progress",
      viewTask: "View Task",
      status: "Status",
      checklist: "Checklist",
      notes: "Notes",
      save: "Save Changes",
      completed: "Completed",
    },
    status: {
      scheduled: "Scheduled",
      inProgress: "In Progress",
      completed: "Completed",
      pending: "Pending",
      overdue: "Overdue",
    },
    priority: {
      high: "High",
      medium: "Medium",
      low: "Low",
    },
  },
  calendar: {
    title: "Task Calendar",
    noTasksForDay: "No tasks scheduled",
  },
  profile: {
    title: "My Profile",
    updateProfile: "Update Profile",
    saved: "Changes saved successfully",
  },
};
