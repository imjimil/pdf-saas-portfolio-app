import type { ComponentType } from 'react';
import type { Options } from '../convert/types';
import type { PageSpec } from '../engines/pdf/ops';
import { CropPanel } from './CropPanel';
import { FormPanel } from './FormPanel';
import { PageGrid } from './PageGrid';
import { RedactPanel } from './RedactPanel';
import { SignPanel } from './SignPanel';

export interface PanelProps {
  files: File[];
  options: Options;
  setOption: (key: string, value: unknown) => void;
}

export interface Panel {
  component: ComponentType<PanelProps>;
  /** Option key the panel fills in. Convert stays disabled until it's set (not null or undefined). */
  requires: string;
}

function OrganizePanel({ files, options, setOption }: PanelProps) {
  return (
    <PageGrid
      file={files[0]}
      password={options.password as string | undefined}
      onPassword={(v) => setOption('password', v)}
      onChange={(layout) => setOption('layout', layout satisfies PageSpec[])}
    />
  );
}

/** Interactive panels that tools (Action.panel) show under the target picker. */
export const PANELS: Record<string, Panel> = {
  pages: { component: OrganizePanel, requires: 'layout' },
  crop: { component: CropPanel, requires: 'box' },
  redact: { component: RedactPanel, requires: 'boxes' },
  form: { component: FormPanel, requires: 'fields' },
  place: { component: SignPanel, requires: 'placement' },
};
