import SettingsTabs from '@/components/settings/SettingsTabs';
import PayrollSettingsEditor from '@/components/hr/PayrollSettingsEditor';

export const instant = false;
export default function Page() { return <><SettingsTabs /><PayrollSettingsEditor /></>; }
