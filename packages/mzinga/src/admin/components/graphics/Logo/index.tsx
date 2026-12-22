import React from 'react'

import { useConfig } from '../../utilities/Config'
import RenderCustomComponent from '../../utilities/RenderCustomComponent'

const css = `
  .graphic-logo path {
    stroke: var(--theme-elevation-1000);
  }

  .graphic-logo text {
    fill: var(--theme-elevation-1000);
  }
`

const MzingaLogo: React.FC = () => (
  <svg
    aria-label="Mzinga"
    className="graphic-logo"
    fill="none"
    height="50"
    role="img"
    viewBox="0 0 180 50"
    width="180"
    xmlns="http://www.w3.org/2000/svg"
  >
    <style>{css}</style>
    <path
      d="M11 15 L2 25 L11 35 M21.5 12 L15.5 38 M26 15 L35 25 L26 35"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3.5"
    />
    <text fontFamily="inherit" fontSize="25" fontWeight="600" letterSpacing="4" x="46" y="34">
      MZINGA
    </text>
  </svg>
)

const Logo: React.FC = () => {
  const {
    admin: {
      components: {
        graphics: { Logo: CustomLogo } = {
          Logo: undefined,
        },
      } = {},
    } = {},
  } = useConfig()

  return <RenderCustomComponent CustomComponent={CustomLogo} DefaultComponent={MzingaLogo} />
}

export default Logo
