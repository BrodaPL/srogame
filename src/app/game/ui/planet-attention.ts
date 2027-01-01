/** Route existing planet warning identifiers independently of the displayed locale. */
export function planetAttentionTab(label: string) {
  switch (label) {
    case 'Empty shipyard queue':
    case 'Damaged ships present':
    case 'Damaged ships without repair capability':
      return 'ships';
    case 'Damaged defences present':
    case 'Damaged defences without repair capability':
      return 'defences';
    case 'Reduced research power':
    case 'Reduced shipyard power':
    case 'Reduced industry power':
      return 'facilities';
    default:
      return 'resources';
  }
}

export function attentionTone(label: string) {
  switch (label) {
    case 'Empty building queue':
    case 'Empty shipyard queue':
    case 'No active research role':
      return 'idle';
    case 'Energy insufficient':
    case 'Damaged ships without repair capability':
    case 'Damaged defences without repair capability':
    case 'Damaged buildings without repair capability':
      return 'danger';
    default:
      return 'warning';
  }
}
