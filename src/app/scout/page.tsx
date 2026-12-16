import { redirect } from "next/navigation";

// Old name for Jarvis; keeps home-screen links and earlier notifications working.
export default function OldScout() {
  redirect("/jarvis");
}
