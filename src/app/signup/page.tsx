import { AuthForm } from "@/components/auth-form";
import { signup } from "@/lib/auth-actions";
import { familyMode } from "@/lib/family";

export const metadata = { title: "Sign up" };

export default function SignupPage() {
  return (
    <div className="space-y-4">
      {familyMode() && (
        <p className="mx-auto max-w-md text-center text-sm text-slate-600">
          This is a private site. Sign up with the email address that was added for you.
        </p>
      )}
      <AuthForm mode="signup" action={signup} />
    </div>
  );
}
