import { SignInScreen } from "@/components/sign-in/sign-in-screen";
import { SampleGoogleButton } from "./sample-button";

export default function LabSignIn() {
  return <SignInScreen action={<SampleGoogleButton />} />;
}
