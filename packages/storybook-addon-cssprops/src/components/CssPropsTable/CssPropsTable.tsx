import * as React from "react";
import { PureArgsTable } from "@storybook/addon-docs/blocks";
import type { ArgTypes } from "storybook/internal/types";
import { useInjectCustomProperties } from "../hooks/useInjectCustomProperties";
import { CssPropertyItemGroup, CustomPropertiesKeyValues } from "./types";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { ADDON_ID } from "../../constants";

export interface CssPropsTableProps {
  customProperties: CssPropertyItemGroup;
  presetColors?: string[];
  storyId?: string;
  inAddonPanel?: boolean;
  defaultExpanded?: boolean;
}

const reduceCssPropertyItemGroupToValue = (
  customProperties: CssPropertyItemGroup,
) => {
  const newParams: CustomPropertiesKeyValues = {};
  Object.keys(customProperties).forEach((key) => {
    newParams[key] = customProperties[key].value;
  });
  return newParams;
};

const detectControlType = (value: string) =>
  CSS.supports("color", value) ? "color" : "text";

const formatForArgsTable = ({
  customProperties,
  presetColors,
  storyId,
  initialCustomProperties,
}: {
  customProperties: CssPropertyItemGroup;
  storyId: string;
  presetColors?: string[];
  initialCustomProperties?: {
    [storyId: string]: CustomPropertiesKeyValues;
  };
}) =>
  Object.keys(customProperties).reduce((previousValue, currentValue) => {
    const customProperty = customProperties[currentValue];
    const initialCustomProperty =
      initialCustomProperties?.[storyId]?.[currentValue] || undefined;
    const description = customProperty.description || "";

    const value = customProperties[currentValue].value;

    previousValue[currentValue] = {
      name: `--${currentValue}`,
      description,
      category: "",
      key: currentValue,
      control: {
        type: customProperty.control || detectControlType(value),
        value: value,
        presetColors,
      },
      table: {
        category: customProperty.category,
        subcategory: customProperty.subcategory,
        // @ts-expect-error - Hack: ArgValue/ArgsSummary looks for an object here, not a string. Trick it into returning null rather than a <span>-</span>
        type: "CSS Custom Property",
        defaultValue: {
          summary: initialCustomProperty,
        },
      },
    };
    return previousValue;
  }, {} as ArgTypes);

const mergeCustomPropertiesWithStoredPropertiesAndFormatForArgsTable = ({
  customProperties,
  storageProperties = {},
  initialCustomProperties,
  storyId,
  presetColors,
}: {
  customProperties: CssPropertyItemGroup;
  storageProperties: CustomPropertiesKeyValues;
  initialCustomProperties: {
    [storyId: string]: CustomPropertiesKeyValues;
  };
  storyId: string;
  presetColors?: string[];
}) => {
  const updatedCustomProperties: CssPropertyItemGroup = { ...customProperties };
  Object.keys(customProperties).forEach((key) => {
    if (storageProperties[key]) {
      updatedCustomProperties[key].value = storageProperties[key];
    }
  });
  return formatForArgsTable({
    customProperties: updatedCustomProperties,
    initialCustomProperties,
    storyId,
    presetColors,
  });
};

export const CssPropsTable = ({
  customProperties = {},
  presetColors,
  storyId = "unknown-story",
  inAddonPanel,
  defaultExpanded = true,
}: CssPropsTableProps) => {
  const tableContainerRef = React.useRef<HTMLDivElement>(null);
  const customPropertyValues =
    reduceCssPropertyItemGroupToValue(customProperties);

  const [storedProperties, setStoredProperties] = useLocalStorage<{
    customProperties: {
      [storyId: string]: CustomPropertiesKeyValues;
    };
    initialCustomProperties: {
      [storyId: string]: CustomPropertiesKeyValues;
    };
  }>({
    key: ADDON_ID,
    defaultValue: {
      customProperties: { [storyId]: customPropertyValues },
      initialCustomProperties: { [storyId]: customPropertyValues },
    },
  });

  React.useEffect(() => {
    if (storedProperties && !("initialCustomProperties" in storedProperties)) {
      // The storage may be formatted in as it is in prior versions, causing storybook to crash, reset it
      setStoredProperties({
        customProperties: { [storyId]: customPropertyValues },
        initialCustomProperties: { [storyId]: customPropertyValues },
      });
    }
    if (!storedProperties.initialCustomProperties[storyId]) {
      setStoredProperties({
        customProperties: storedProperties.customProperties,
        initialCustomProperties: {
          ...storedProperties.initialCustomProperties,
          [storyId]: customPropertyValues,
        },
      });
    }
  }, [customPropertyValues, setStoredProperties, storedProperties, storyId]);

  React.useEffect(() => {
    if (!storedProperties.initialCustomProperties[storyId]) {
      setStoredProperties({
        customProperties: {
          ...storedProperties.customProperties,
          [storyId]: customPropertyValues,
        },
        initialCustomProperties: {
          ...storedProperties.initialCustomProperties,
          [storyId]: customPropertyValues,
        },
      });
    }
  }, [
    customPropertyValues,
    setStoredProperties,
    storedProperties.customProperties,
    storedProperties.initialCustomProperties,
    storyId,
  ]);

  const [rows, setRows] = React.useState(
    formatForArgsTable({
      customProperties,
      presetColors,
      storyId,
      initialCustomProperties: storedProperties.initialCustomProperties,
    }),
  );

  const handleUpdateStorage = (args: CustomPropertiesKeyValues) => {
    const newProperties = {} as CustomPropertiesKeyValues;

    Object.keys(args).forEach((key) => {
      newProperties[key] = args[key];
    });
    const mergedProperties = {
      ...storedProperties.customProperties[storyId],
      ...newProperties,
    };
    setStoredProperties({
      ...storedProperties,
      customProperties: {
        ...storedProperties.customProperties,
        [storyId]: mergedProperties,
      },
    });
    const newRows =
      mergeCustomPropertiesWithStoredPropertiesAndFormatForArgsTable({
        customProperties,
        storageProperties: mergedProperties,
        initialCustomProperties: storedProperties.initialCustomProperties,
        storyId,
        presetColors,
      });
    setRows(newRows);
  };

  useInjectCustomProperties(storedProperties.customProperties?.[storyId]);

  const handleResetProps = () => {
    setStoredProperties({
      customProperties: {
        ...storedProperties.customProperties,
        [storyId]: storedProperties.initialCustomProperties[storyId],
      },
      initialCustomProperties: storedProperties.initialCustomProperties,
    });
    // We can't reset the args table colour control unfortunately :/
    // Clear the storage and reload for now.
    window.location.reload();
  };

  const toggleAllSections = (expanded: boolean) => {
    const clickMatchingSection = () => {
      const sectionRows = tableContainerRef.current?.querySelectorAll<HTMLTableRowElement>(
        'tbody tr[title^="Hide "], tbody tr[title^="Show "]',
      );

      if (!sectionRows) return;

      let clickedSection = false;
      sectionRows.forEach((sectionRow) => {
        const isExpanded = sectionRow.title.startsWith("Hide ");
        if (isExpanded !== expanded) {
          sectionRow.querySelector<HTMLButtonElement>("button")?.click();
          clickedSection = true;
        }
      });

      if (clickedSection) {
        window.requestAnimationFrame(clickMatchingSection);
      }
    };

    window.requestAnimationFrame(clickMatchingSection);
  };

  React.useEffect(() => {
    if (!defaultExpanded) {
      toggleAllSections(false);
    }
  }, []);

  React.useEffect(() => {
    const newRows =
      mergeCustomPropertiesWithStoredPropertiesAndFormatForArgsTable({
        customProperties,
        storageProperties: storedProperties.customProperties[storyId],
        initialCustomProperties: storedProperties.initialCustomProperties,
        storyId,
        presetColors,
      });
    setRows(newRows);
  }, [customProperties, presetColors, storedProperties, storyId]);

  const [stateStoryId, setStateStoryId] = React.useState(storyId);

  React.useEffect(() => {
    setStateStoryId(storyId);
  }, [storyId]);

  return (
    <div ref={tableContainerRef}>
      <div
        role="toolbar"
        aria-label="CSS custom property category controls"
        style={{
          display: "flex",
          gap: "8px",
          justifyContent: "flex-end",
          marginBottom: inAddonPanel ? "8px" : "-16px",
        }}
      >
        <button type="button" onClick={() => toggleAllSections(false)}>
          Collapse all
        </button>
        <button type="button" onClick={() => toggleAllSections(true)}>
          Expand all
        </button>
      </div>
      <PureArgsTable
        key={stateStoryId}
        inAddonPanel={inAddonPanel}
        resetArgs={handleResetProps}
        rows={rows}
        updateArgs={(arg) => {
          const [name] = Object.keys(arg);
          const value = arg[name];
          handleUpdateStorage({ [name]: value });
        }}
      />
    </div>
  );
};
