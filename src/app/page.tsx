import { redirect } from "next/navigation";

/**
 * The main page is the kiosk: the museum is explored there (gestures or touch, journeys through
 * time, audio guide, chat). Query parameters (`?lang=kk`, `?input=touch`, deep links) are kept.
 * Exhibit cards opened by QR codes stay at /e/<id>.
 */
export default async function Home(props: PageProps<"/">) {
  const sp = await props.searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, v);
  }
  const qs = query.toString();
  redirect(qs ? `/kiosk?${qs}` : "/kiosk");
}
