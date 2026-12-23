import { revalidatePath } from "next/cache";

export const wakeWorkers = () => {
  if (process.env.VERCEL) revalidatePath("/wake");
};
