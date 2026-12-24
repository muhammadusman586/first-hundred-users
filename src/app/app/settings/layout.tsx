import { Title } from "@/components/dash/Results";
import { PageTabs } from "@/components/PageTabs";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid max-w-5xl gap-6">
      <Title>Settings</Title>
      <PageTabs
        label="Settings"
        tabs={[
          ["General", "/app/settings"],
          ["Usage", "/app/settings/usage"],
          ["Your data", "/app/settings/your-data"],
        ]}
      />
      <div className="grid gap-8 *:first:border-t-0 *:first:pt-0">{children}</div>
    </div>
  );
}
