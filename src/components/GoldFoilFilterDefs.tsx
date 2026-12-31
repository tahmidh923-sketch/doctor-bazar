/**
 * Global zero-size SVG lighting filters turning live Admin & Shopkeeper text
 * into inflated, glossy 3D metallic gold foil balloon typography.
 */
export function GoldFoilFilterDefs() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden"
    >
      <defs>
        {/* Large Hero & Profile Names (ProfileCard h2, GreetingHeader h2) */}
        <filter
          id="goldFoil3D"
          x="-18%"
          y="-28%"
          width="136%"
          height="156%"
          colorInterpolationFilters="sRGB"
        >
          {/* Slightly plump rounded shape */}
          <feMorphology in="SourceAlpha" operator="dilate" radius="0.4" result="plump" />
          {/* Rounded balloon height map */}
          <feGaussianBlur in="plump" stdDeviation="2.0" result="height" />

          {/* Bright sunny honey-gold base matching reference foil */}
          <feFlood floodColor="#F9CA3E" result="goldBase" />
          <feComposite in="goldBase" in2="plump" operator="in" result="goldShape" />

          {/* High-elevation diffuse light keeps the whole face bright luminous gold */}
          <feDiffuseLighting
            in="height"
            surfaceScale="3.2"
            diffuseConstant="1.45"
            lightingColor="#FFF6CE"
            result="diffuse"
          >
            <feDistantLight azimuth="235" elevation="68" />
          </feDiffuseLighting>
          <feComposite in="diffuse" in2="plump" operator="in" result="diffuseClipped" />
          <feBlend in="goldShape" in2="diffuseClipped" mode="multiply" result="shadedGold" />

          {/* Subtle warm golden-bronze bottom rim for crisp 3D edge depth */}
          <feOffset in="height" dx="-0.5" dy="-0.75" result="rimShift" />
          <feComposite in="plump" in2="rimShift" operator="out" result="rimEdge" />
          <feFlood floodColor="#9A5B04" floodOpacity="0.42" result="bronzeColor" />
          <feComposite in="bronzeColor" in2="rimEdge" operator="in" result="bronzeRim" />
          <feMerge result="withRim">
            <feMergeNode in="shadedGold" />
            <feMergeNode in="bronzeRim" />
          </feMerge>

          {/* Glossy mirror foil specular glint */}
          <feSpecularLighting
            in="height"
            surfaceScale="5.2"
            specularConstant="1.75"
            specularExponent="22"
            lightingColor="#FFFDF4"
            result="specular"
          >
            <feDistantLight azimuth="232" elevation="58" />
          </feSpecularLighting>
          <feComposite in="specular" in2="plump" operator="in" result="specClipped" />

          {/* Combine luminous gold body + crisp white-gold mirror glints */}
          <feComposite
            in="specClipped"
            in2="withRim"
            operator="arithmetic"
            k1="0"
            k2="1"
            k3="1"
            k4="0"
            result="foilBody"
          />

          {/* Grounded shadow + soft warm ambient gold halo */}
          <feDropShadow
            in="foilBody"
            dx="0"
            dy="1.4"
            stdDeviation="0.8"
            floodColor="#3A1F00"
            floodOpacity="0.52"
            result="shadowed"
          />
          <feDropShadow
            in="shadowed"
            dx="0"
            dy="0"
            stdDeviation="2.4"
            floodColor="#F8C83E"
            floodOpacity="0.28"
          />
        </filter>

        {/* Compact / Inline Names (sidebar, tables, badges, "নাম: Tahmid") */}
        <filter
          id="goldFoil3DSmall"
          x="-12%"
          y="-22%"
          width="124%"
          height="144%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceAlpha" stdDeviation="0.95" result="heightSm" />
          <feFlood floodColor="#FCD149" result="goldBaseSm" />
          <feComposite in="goldBaseSm" in2="SourceAlpha" operator="in" result="goldShapeSm" />

          <feDiffuseLighting
            in="heightSm"
            surfaceScale="2.2"
            diffuseConstant="1.48"
            lightingColor="#FFF8D8"
            result="diffuseSm"
          >
            <feDistantLight azimuth="235" elevation="72" />
          </feDiffuseLighting>
          <feComposite in="diffuseSm" in2="SourceAlpha" operator="in" result="diffuseSmClip" />
          <feBlend in="goldShapeSm" in2="diffuseSmClip" mode="multiply" result="shadedSm" />

          <feSpecularLighting
            in="heightSm"
            surfaceScale="3.6"
            specularConstant="1.5"
            specularExponent="20"
            lightingColor="#FFFDF4"
            result="specSm"
          >
            <feDistantLight azimuth="232" elevation="60" />
          </feSpecularLighting>
          <feComposite in="specSm" in2="SourceAlpha" operator="in" result="specSmClip" />

          <feComposite
            in="specSmClip"
            in2="shadedSm"
            operator="arithmetic"
            k1="0"
            k2="1"
            k3="1"
            k4="0"
            result="foilSm"
          />
          <feDropShadow
            in="foilSm"
            dx="0"
            dy="0.9"
            stdDeviation="0.5"
            floodColor="#3B2000"
            floodOpacity="0.45"
            result="smShadow"
          />
          <feDropShadow
            in="smShadow"
            dx="0"
            dy="0"
            stdDeviation="1.4"
            floodColor="#F9CA3E"
            floodOpacity="0.2"
          />
        </filter>
      </defs>
    </svg>
  );
}
