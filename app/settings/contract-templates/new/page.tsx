import SettingsTabs from '@/components/settings/SettingsTabs';
import TemplateEditor from '@/components/contracts/TemplateEditor';
import FreshOnVisit from '@/components/ui/FreshOnVisit';
export const instant = false;
export default function Page() { return <><SettingsTabs /><FreshOnVisit><TemplateEditor mode="create" /></FreshOnVisit></>; }
