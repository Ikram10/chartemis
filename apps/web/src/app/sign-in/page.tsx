import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInScreen } from "@/components/sign-in/sign-in-screen";
import { GoogleSignIn } from "./google-sign-in";

export const metadata: Metadata = { title: "Sign in · Chartemis" };

/** Sign-in: the signature night-sky screen (design-direction §6) with the working Google button. */
export default function SignInPage() {
  return (
    <SignInScreen
      action={
        <Suspense>
          <GoogleSignIn />
        </Suspense>
      }
    />
  );
}
