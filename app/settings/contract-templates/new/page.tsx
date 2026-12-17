import SettingsTabs from '@/components/settings/SettingsTabs';
import TemplateEditor from '@/components/contracts/TemplateEditor';
export const instant = false;
export default function Page() { return <><SettingsTabs /><TemplateEditor mode="create" /></>; }
