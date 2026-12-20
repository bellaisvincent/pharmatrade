import { redirect } from "next/navigation";

// Écran remplacé par le nouveau plan promo / tableau de bord
export default function Page() {
  redirect("/plan-promo");
}
