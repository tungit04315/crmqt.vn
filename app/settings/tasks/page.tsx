import SettingsTabs from '@/components/settings/SettingsTabs';
import TaskConfigEditor from '@/components/tasks/TaskConfigEditor';

export const instant = false;
export default function Page() { return <><SettingsTabs /><TaskConfigEditor /></>; }
