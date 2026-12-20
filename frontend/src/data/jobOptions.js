export const JOB_TITLE_OPTIONS = [
  "Full Stack Developer",
  "Frontend Developer",
  "Backend Developer",
  "Python Developer",
  "Java Developer",
  "Software Development Engineer (SDE)",
  "React.js Developer",
  "Node.js Developer",
  "Data Analyst",
  "Data Scientist",
  "Machine Learning Engineer",
  "AI / GenAI Engineer",
  "DevOps Engineer",
  "Cloud Engineer",
  "QA / Test Automation Engineer",
  "UI/UX Designer",
  "Mobile App Developer (Flutter / React Native)",
  "Cybersecurity Analyst",
  "Database Administrator",
  "Business Analyst",
  "Product Manager",
  "Project Manager",
  "HR Recruiter / Talent Acquisition Specialist",
  "Digital Marketing Specialist",
  "Sales Executive",
  "Customer Support Engineer",
  "Software Engineering Intern",
  "Data Analytics Intern",
];

export const DEPARTMENT_OPTIONS = [
  "Engineering",
  "Software Development",
  "Data & AI",
  "Product Management",
  "Design / UI-UX",
  "QA & Testing",
  "Cloud & DevOps",
  "Cybersecurity",
  "IT & Infrastructure",
  "Human Resources",
  "Marketing",
  "Sales & Business Development",
  "Finance & Accounting",
  "Operations",
  "Customer Success & Support",
  "Research & Development",
  "Legal & Compliance",
];

export const LOCATION_OPTIONS = [
  "Remote",
  "Hybrid",
  "On-site",
  "Remote (India)",
  "Remote (Global)",
  "Bengaluru, India",
  "Bengaluru / Hybrid",
  "Chennai, India",
  "Coimbatore, India",
  "Hyderabad, India",
  "Pune, India",
  "Mumbai, India",
  "Delhi NCR, India",
  "Noida, India",
  "Gurugram, India",
  "Kochi, India",
  "Kolkata, India",
  "Ahmedabad, India",
];

export const EMPLOYMENT_TYPE_OPTIONS = [
  "Full-time",
  "Part-time",
  "Internship",
  "Contract",
  "Freelance",
  "Graduate Trainee",
  "Apprenticeship",
  "Temporary",
];

export const EXPERIENCE_LEVEL_OPTIONS = [
  "Fresher / Intern (0 yrs)",
  "Entry-level (0-2 yrs)",
  "Junior (1-3 yrs)",
  "Mid-level (2-5 yrs)",
  "Senior (5-8 yrs)",
  "Lead / Staff (8-12 yrs)",
  "Principal / Director (12+ yrs)",
];

export const SKILL_OPTION_GROUPS = [
  {
    category: "Languages",
    skills: ["Python", "Java", "JavaScript", "TypeScript", "C", "C++", "C#", "Go", "SQL", "PHP"],
  },
  {
    category: "Web & Frontend",
    skills: ["HTML", "CSS", "Tailwind CSS", "React", "Next.js", "Vue.js", "Angular", "Redux", "Bootstrap"],
  },
  {
    category: "Backend & APIs",
    skills: ["FastAPI", "Django", "Flask", "Node.js", "Express.js", "Spring Boot", "REST API", "GraphQL", "Microservices"],
  },
  {
    category: "Databases",
    skills: ["MongoDB", "PostgreSQL", "MySQL", "SQLite", "Redis", "Firebase", "DBMS"],
  },
  {
    category: "Cloud & DevOps",
    skills: ["AWS", "Azure", "GCP", "Docker", "Kubernetes", "CI/CD", "Git", "GitHub", "Linux", "GitHub Actions"],
  },
  {
    category: "Data & AI",
    skills: ["Machine Learning", "Deep Learning", "NLP", "Generative AI", "LLM", "RAG", "LangChain", "Pandas", "NumPy", "Power BI", "Tableau", "Excel", "Data Analytics"],
  },
  {
    category: "Testing & Soft Skills",
    skills: ["Pytest", "Jest", "Selenium", "Agile", "Scrum", "Jira", "Figma", "Postman", "Communication", "Teamwork", "Problem Solving", "Leadership"],
  },
];

export const ALL_PRESET_SKILLS = SKILL_OPTION_GROUPS.flatMap((g) => g.skills);
