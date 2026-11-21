import { SignInScreen } from "@/components/sign-in/sign-in-screen";
import { SampleGoogleButton } from "../sample-button";

export default function LabSignInRefused() {
  return <SignInScreen action={<SampleGoogleButton refused />} />;
}
