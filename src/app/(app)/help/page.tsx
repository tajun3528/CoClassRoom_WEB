import { ChevronDown } from "lucide-react";
import { PageHeader } from "@/components/chrome";
import { Page } from "@/components/ui";

const FAQS: [question: string, answer: string][] = [
  [
    "How do I join a classroom?",
    'Ask your teacher for the class code (or QR code) and use "Join classroom" on the home screen.',
  ],
  [
    "How do I create a classroom?",
    'As a teacher, select "Create classroom" on the home screen. You\'ll get a class code and QR code to share with students.',
  ],
  [
    "What's the difference between a quiz and an assignment?",
    "Quizzes are auto-graded (multiple choice/true-false) with optional manual grading for short answers. Assignments are free-form work — students submit text and/or a file, and the teacher grades it directly.",
  ],
  [
    "What is Self-Evaluation?",
    "Students can build their own practice quizzes with AI to test themselves — these aren't tied to a classroom and only you can see them.",
  ],
  [
    "How does AI question generation work?",
    'On the quiz builder, select "Generate with AI", describe a topic, and review the drafts before adding them — nothing is added to the quiz until you accept it.',
  ],
  [
    "Can I add a co-teacher?",
    'Yes — open a classroom\'s People tab and select "Manage" to invite another teacher account by email.',
  ],
  [
    "Why don't I see notifications?",
    "Notifications are posted when a teacher shares something new (a post, quiz, or assignment) in a classroom you belong to.",
  ],
];

export default function HelpPage() {
  return (
    <>
      <PageHeader title="Help & Support" />
      <Page className="max-w-3xl space-y-2">
        {FAQS.map(([question, answer]) => (
          <details key={question} className="group rounded-xl border border-line bg-white">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
              <span className="flex-1">{question}</span>
              <ChevronDown className="size-5 shrink-0 text-ink-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="px-4 pb-4">{answer}</p>
          </details>
        ))}
      </Page>
    </>
  );
}
