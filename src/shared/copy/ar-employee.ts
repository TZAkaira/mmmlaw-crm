export const arEmployee = {
  locale: "ar",
  direction: "rtl",
  workspace: {
    navigation: [
      { id: "/workspace", label: "لوحة التحكم" },
      { id: "/workspace/tasks", label: "مهامي" },
      { id: "/workspace/calendar", label: "التقويم" },
      { id: "/workspace/profile", label: "الملف الشخصي" },
    ],
    pageTitles: {
      "/workspace": "لوحة التحكم",
      "/workspace/tasks": "مهامي",
      "/workspace/task/:id": "تفاصيل المهمة",
      "/workspace/calendar": "تقويم المهام",
      "/workspace/profile": "الملف الشخصي",
    },
  },
  tasks: {
    title: "جميع المهام",
    searchPlaceholder: "بحث في المهام...",
    noResults: "لا توجد مهام",
    labels: {
      assignedDate: "تاريخ الإسناد",
      deadline: "الموعد النهائي",
      priority: "الأولوية",
      progress: "التقدم",
      viewTask: "عرض المهمة",
      status: "الحالة",
      checklist: "قائمة المهام",
      notes: "ملاحظات",
      save: "حفظ التغييرات",
      completed: "مكتملة",
    },
    status: {
      scheduled: "مجدولة",
      inProgress: "قيد التنفيذ",
      completed: "مكتملة",
      pending: "قيد الانتظار",
      overdue: "متأخرة",
    },
    priority: {
      high: "عالية",
      medium: "متوسطة",
      low: "منخفضة",
    },
  },
  calendar: {
    title: "تقويم المهام",
    noTasksForDay: "لا توجد مهام مجدولة",
  },
  profile: {
    title: "ملفي الشخصي",
    updateProfile: "تحديث الملف الشخصي",
    saved: "تم حفظ التغييرات بنجاح",
  },
};
