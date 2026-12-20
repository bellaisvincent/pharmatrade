import { renderModule } from "@/lib/modules";

export const dynamic = "force-dynamic";

export async function GET() {
  return renderModule("planogramme");
}
