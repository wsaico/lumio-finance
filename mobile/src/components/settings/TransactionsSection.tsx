import { View } from 'react-native';
import { Camera, Paperclip, Repeat, Sparkles } from 'lucide-react-native';
import { SettingsGroup, SettingsRow, SettingsSwitch } from './SettingsShared';
import { ChoiceRow } from './ChoiceRow';
import {
  useSettingsStore,
  type ConfirmAmountMode,
  type ManualPayDateMode,
  type TxAmountTotalStyle,
  type TxListDensity,
} from '@/stores/settings-store';
import { GROUPS, SETTINGS, budgetFigure, goalFigure } from '@/lib/settings-catalog';

/** Transacciones: mismos grupos, nombres y opciones que en la web (lib/settings-catalog). */
export function TransactionsSection() {
  const store = useSettingsStore();

  return (
    <View style={{ gap: 18 }}>
      <SettingsGroup title={GROUPS.list}>
        <ChoiceRow
          title={SETTINGS.txListDensity.title}
          description={SETTINGS.txListDensity.description}
          options={SETTINGS.txListDensity.options}
          value={store.txListDensity}
          onChange={(v) => store.setTxListDensity(v as TxListDensity)}
        />
        <ChoiceRow
          title={SETTINGS.txAmountTotalStyle.title}
          description={SETTINGS.txAmountTotalStyle.description}
          options={SETTINGS.txAmountTotalStyle.options}
          value={store.txAmountTotalStyle}
          onChange={(v) => store.setTxAmountTotalStyle(v as TxAmountTotalStyle)}
          bordered
        />
      </SettingsGroup>

      <SettingsGroup title={GROUPS.adding}>
        <SettingsRow
          Icon={Sparkles}
          title={SETTINGS.autoSuggestTitles.title}
          description={SETTINGS.autoSuggestTitles.description}
          right={<SettingsSwitch value={store.autoSuggestTitles} onValueChange={store.setAutoSuggestTitles} />}
        />
        <SettingsRow
          Icon={Paperclip}
          title={SETTINGS.showAttachmentsButton.title}
          description={SETTINGS.showAttachmentsButton.description}
          right={<SettingsSwitch value={store.showAttachmentsButton} onValueChange={store.setShowAttachmentsButton} />}
        />
        <SettingsRow
          Icon={Camera}
          title={SETTINGS.enableAIReceiptScanning.title}
          description={SETTINGS.enableAIReceiptScanning.description}
          right={<SettingsSwitch value={store.enableAIReceiptScanning} onValueChange={store.setEnableAIReceiptScanning} />}
          isLast
        />
      </SettingsGroup>

      <SettingsGroup title={GROUPS.scheduled}>
        <SettingsRow
          Icon={Repeat}
          title={SETTINGS.defaultAutoPayRecurring.title}
          description={SETTINGS.defaultAutoPayRecurring.description}
          right={<SettingsSwitch value={store.defaultAutoPayRecurring} onValueChange={store.setDefaultAutoPayRecurring} />}
        />
        <ChoiceRow
          title={SETTINGS.manualPayDateMode.title}
          description={SETTINGS.manualPayDateMode.description}
          options={SETTINGS.manualPayDateMode.options}
          value={store.manualPayDateMode}
          onChange={(v) => store.setManualPayDateMode(v as ManualPayDateMode)}
          bordered
        />
        <ChoiceRow
          title={SETTINGS.confirmAmountMode.title}
          description={SETTINGS.confirmAmountMode.description}
          options={SETTINGS.confirmAmountMode.options}
          value={store.confirmAmountMode}
          onChange={(v) => store.setConfirmAmountMode(v as ConfirmAmountMode)}
          bordered
        />
      </SettingsGroup>

      <SettingsGroup title={GROUPS.figures}>
        <ChoiceRow
          title={SETTINGS.budgetTotalType.title}
          description={SETTINGS.budgetTotalType.description}
          options={SETTINGS.budgetTotalType.options}
          value={budgetFigure(store.budgetTotalType)}
          onChange={(v) => store.setBudgetTotalType(budgetFigure(v))}
        />
        <ChoiceRow
          title={SETTINGS.goalTotalType.title}
          description={SETTINGS.goalTotalType.description}
          options={SETTINGS.goalTotalType.options}
          value={goalFigure(store.goalTotalType)}
          onChange={(v) => store.setGoalTotalType(goalFigure(v))}
          bordered
        />
      </SettingsGroup>
    </View>
  );
}
