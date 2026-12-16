import React from 'react'
import { useTranslation } from 'react-i18next'

import { useConfig } from '../../utilities/Config'
import RenderCustomComponent from '../../utilities/RenderCustomComponent'

const css = `
  .graphic-icon {
    width: 18px;
    height: 18px;
  }

  .graphic-icon path {
    stroke: var(--theme-elevation-1000);
  }

  @media (max-width: 768px) {
    .graphic-icon {
      width: 16px;
      height: 16px;
    }
  }
`

const MzingaIcon: React.FC = () => {
  const { t } = useTranslation()

  return (
    <span title={t('general:dashboard')}>
      <svg
        className="graphic-icon"
        fill="none"
        height="100%"
        viewBox="0 0 25 25"
        width="100%"
        xmlns="http://www.w3.org/2000/svg"
      >
        <style>{css}</style>
        <path
          d="M7.5 6.5 L1.5 12.5 L7.5 18.5 M14.5 4 L10.5 21 M17.5 6.5 L23.5 12.5 L17.5 18.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.4"
        />
      </svg>
    </span>
  )
}

const Icon: React.FC = () => {
  const {
    admin: {
      components: {
        graphics: { Icon: CustomIcon } = {
          Icon: undefined,
        },
      } = {},
    } = {},
  } = useConfig()

  return <RenderCustomComponent CustomComponent={CustomIcon} DefaultComponent={MzingaIcon} />
}

export default Icon
