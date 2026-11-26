import { memo, useEffect, useMemo, useRef } from "react";
import { useState } from "react";
import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import { dateToNumber, getHijriYear, getYearLabel } from "../lib/timeline";
import type { CalendarMode } from "../lib/timeline/types";
import type { TimelineItem } from "../lib/timeline/types";
import type { TimelineProfile } from "../lib/timeline/profiles";
import { useEscapeLayer } from "./useEscapeLayer";

type TimelineControlsProps = {
  pixelsPerYear: number;
  calendarMode: CalendarMode;
  editMode: boolean;
  showAddForm: boolean;
  onToggleAddForm: () => void;
  setPixelsPerYear: Dispatch<SetStateAction<number>>;
  setCalendarMode: Dispatch<SetStateAction<CalendarMode>>;
  setEditMode: Dispatch<SetStateAction<boolean>>;
  onExportProfile: (profileId: string) => void;
  onImportProfile: (profileId: string, file: File) => void;
  showItemList: boolean;
  setShowItemList: Dispatch<SetStateAction<boolean>>;
  onZoomIn: () => void;
  onZoomOut: () => void;
  items: TimelineItem[];
  onSearchSelect: (item: TimelineItem) => void;
  profiles: TimelineProfile[];
  activeProfileId: string;
  onSelectProfile: (profileId: string) => void;
  onCreateProfile: () => void;
  onRenameProfile: (profileId: string, name: string) => void;
  lineageActive: boolean;
  showAncestors: boolean;
  showDescendants: boolean;
  onToggleAncestors: () => void;
  onToggleDescendants: () => void;
};

const buttonStyle = {
  minHeight: "32px",
  padding: "6px 8px",
  border: "1px solid #cbd5e1",
  borderRadius: "4px",
  backgroundColor: "white",
  color: "#1e293b",
  cursor: "pointer",
  fontSize: "12px",
  fontWeight: 600,
};

function TimelineControlsImpl({
  pixelsPerYear,
  calendarMode,
  editMode,
  showAddForm,
  onToggleAddForm,
  setPixelsPerYear,
  setCalendarMode,
  setEditMode,
  onExportProfile,
  onImportProfile,
  showItemList,
  setShowItemList,
  onZoomIn,
  onZoomOut,
  items,
  onSearchSelect,
  profiles,
  activeProfileId,
  onSelectProfile,
  onCreateProfile,
  onRenameProfile,
  lineageActive,
  showAncestors,
  showDescendants,
  onToggleAncestors,
  onToggleDescendants,
}: TimelineControlsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [profilesOpen, setProfilesOpen] = useState(false);
  const [importProfileId, setImportProfileId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEscapeLayer(editMode, () => {
    setEditMode(false);
    setShowItemList(false);
  });
  useEscapeLayer(searchOpen, () => {
    setSearchOpen(false);
    setSearchQuery("");
  });
  useEscapeLayer(profilesOpen, () => {
    setProfilesOpen(false);
  });

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const key = event.key.toLowerCase();
      if (key !== "f" && key !== "e") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;

      event.preventDefault();
      if (key === "e") {
        if (editMode) setShowItemList(false);
        setEditMode(!editMode);
        return;
      }

      setSearchOpen(true);
      searchInputRef.current?.focus();
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [editMode, setEditMode, setShowItemList]);

  const matchingItems = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return [];

    return items.filter((item) =>
      `${item.title} ${item.fullName ?? ""}`
        .toLocaleLowerCase()
        .includes(query)
    ).slice(0, 8);
  }, [items, searchQuery]);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file && importProfileId) onImportProfile(importProfileId, file);
    setImportProfileId(null);
    event.target.value = "";
  }

  return (
    <div
      onPointerDown={(event) => event.stopPropagation()}
      className="ui-panel timeline-controls-panel"
      style={{
        position: "absolute",
        top: "20px",
        right: "20px",
        zIndex: 10,
        width: "min(290px, calc(100vw - 40px))",
        maxHeight: "calc(100vh - 40px)",
        overflowY: "auto",
        padding: "12px",
        boxSizing: "border-box",
        backgroundColor: "rgba(248,250,252,0.96)",
        border: "1px solid rgba(203,213,225,0.9)",
        borderRadius: "6px",
        boxShadow: "0 8px 22px rgba(15,23,42,0.22)",
      }}
    >
      <button
        className="ui-button"
        type="button"
        aria-expanded={profilesOpen}
        data-tooltip="View, select, import, or export timeline profiles"
        onClick={() => setProfilesOpen((current) => !current)}
        style={{ ...buttonStyle, width: "100%", marginBottom: "10px", backgroundColor: profilesOpen ? "#dbeafe" : "white" }}
      >
        Profiles
      </button>

      <div>
        <span className="control-heading">Items</span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "6px" }}>
        <button className="ui-button" type="button" data-tooltip="Turn timeline editing tools on or off" onClick={() => setEditMode((current) => { if (current) setShowItemList(false); return !current; })} style={{ ...buttonStyle, backgroundColor: editMode ? "#dbeafe" : "white" }}>
          {editMode ? "Editing" : "Edit"}
        </button>
        <button className="ui-button" type="button" data-tooltip="Create a new timeline item" onClick={onToggleAddForm} style={buttonStyle}>
          {showAddForm ? "Close" : "Add Item"}
        </button>
        {editMode && (
          <button className="ui-button" type="button" data-tooltip="Browse and edit timeline items" onClick={() => setShowItemList((current) => !current)} style={{ ...buttonStyle, backgroundColor: showItemList ? "#dbeafe" : "white", gridColumn: "1 / -1", justifySelf: "center", width: "50%" }}>
            Items
          </button>
        )}
        </div>
        <div style={{ position: "relative", marginTop: "7px" }}>
          <button
            className="ui-button"
            type="button"
            data-tooltip="Find a timeline item by name"
            aria-expanded={searchOpen}
            onClick={() => {
              setSearchOpen((current) => !current);
              setSearchQuery("");
            }}
            style={{ ...buttonStyle, width: "100%" }}
          >
            {searchOpen ? "Close search" : "Search items"}
          </button>
          {searchOpen && (
            <div style={{ marginTop: "6px" }}>
              <input
                ref={searchInputRef}
                autoFocus
                type="search"
                aria-label="Search timeline items"
                placeholder="Search names..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                style={{ width: "100%", boxSizing: "border-box", padding: "8px 9px", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white", color: "#1e293b", fontSize: "13px" }}
              />
              {searchQuery.trim() && (
                <div role="listbox" aria-label="Matching timeline items" style={{ maxHeight: "220px", overflowY: "auto", marginTop: "4px", border: "1px solid #dbe2e8", borderRadius: "4px", backgroundColor: "white", boxShadow: "0 6px 14px rgba(15,23,42,0.14)" }}>
                  {matchingItems.length > 0 ? matchingItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected="false"
                      onClick={() => {
                        onSearchSelect(item);
                        setSearchQuery("");
                        setSearchOpen(false);
                      }}
                      style={{ display: "block", width: "100%", padding: "8px 9px", border: "none", borderBottom: "1px solid #edf0f2", backgroundColor: "white", color: "#1e293b", textAlign: "left", cursor: "pointer" }}
                    >
                      <span style={{ display: "block", fontSize: "13px", fontWeight: 600 }}>{item.title}</span>
                      {item.fullName && <span style={{ display: "block", marginTop: "1px", color: "#7b8490", fontSize: "11px" }}>{item.fullName}</span>}
                      {(() => {
                        const date = item.type === "period" && item.endDate
                          ? item.endDate
                          : item.startDate;
                        const gregorianNumber = dateToNumber(date);
                        const gregorianLabel = getYearLabel(gregorianNumber);
                        const hijriLabel = date.era === "CE" && gregorianNumber > 622
                          ? `${getHijriYear(gregorianNumber)} AH`
                          : null;
                        return (
                          <span style={{ display: "block", marginTop: "2px", color: "#64748b", fontSize: "11px" }}>
                            {gregorianLabel}{hijriLabel ? ` / ${hijriLabel}` : ""}
                          </span>
                        );
                      })()}
                    </button>
                  )) : (
                    <div style={{ padding: "9px", color: "#64748b", fontSize: "12px" }}>No matching items.</div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="control-section">
        <span className="control-heading">View</span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "6px" }}>
        <button className="ui-button" type="button" data-tooltip="Zoom in on the timeline" onClick={onZoomIn} style={buttonStyle}>+</button>
        <button className="ui-button" type="button" data-tooltip="Zoom out on the timeline" onClick={onZoomOut} style={buttonStyle}>-</button>
        </div>
      </div>

      {lineageActive && (
        <div className="control-section">
          <span className="control-heading">Lineage</span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "6px" }}>
            <button
              className="ui-button"
              type="button"
              data-tooltip="Include this item's teachers and their teachers"
              aria-pressed={showAncestors}
              onClick={onToggleAncestors}
              style={{ ...buttonStyle, backgroundColor: showAncestors ? "#dbeafe" : "white" }}
            >
              Ancestors
            </button>
            <button
              className="ui-button"
              type="button"
              data-tooltip="Include this item's students and their students"
              aria-pressed={showDescendants}
              onClick={onToggleDescendants}
              style={{ ...buttonStyle, backgroundColor: showDescendants ? "#dbeafe" : "white" }}
            >
              Descendents
            </button>
          </div>
          <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: "11px", lineHeight: 1.4 }}>
            Hover over a box to highlight its direct students. Hold Shift to highlight its teachers.
          </p>
        </div>
      )}

      <label className="control-section" style={{ display: "block", color: "#334155", fontSize: "12px" }}>
        <span className="control-heading">Year spacing</span>
        <input type="range" min="0.1" max="10" step="0.1" value={pixelsPerYear} data-tooltip="Adjust spacing between timeline years" onChange={(event) => setPixelsPerYear(Number(event.target.value))} style={{ display: "block", width: "100%", marginTop: "6px" }} />
      </label>

      <label className="control-section" style={{ display: "block", color: "#334155", fontSize: "12px" }}>
        <span className="control-heading">Date Type</span>
        <select value={calendarMode} data-tooltip="Choose which calendar labels appear on the timeline" onChange={(event) => setCalendarMode(event.target.value as CalendarMode)} style={{ display: "block", width: "100%", marginTop: "6px", padding: "7px", border: "1px solid #cbd5e1", borderRadius: "4px", backgroundColor: "white" }}>
          <option value="gregorian">Gregorian</option>
          <option value="hijri">Hijri</option>
        </select>
      </label>

      {profilesOpen && (
        <div
          className="ui-panel"
          style={{
            position: "relative",
            width: "100%",
            boxSizing: "border-box",
            marginBottom: "10px",
            padding: "10px",
            backgroundColor: "white",
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            boxShadow: "0 4px 12px rgba(15,23,42,0.10)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <span className="control-heading">Profiles</span>
            <button
              className="ui-button"
              type="button"
              aria-label="Create blank profile"
              data-tooltip="Create a blank profile"
              onClick={() => {
                onCreateProfile();
                setProfilesOpen(false);
              }}
              style={{ ...buttonStyle, width: "32px", minHeight: "32px", padding: 0, fontSize: "18px", lineHeight: 1 }}
            >
              +
            </button>
          </div>
          <div style={{ display: "grid", gap: "7px", marginTop: "7px" }}>
            {profiles.map((profile) => (
              <div
                key={profile.id}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) auto auto",
                  alignItems: "center",
                  gap: "5px",
                  padding: "6px",
                  border: "1px solid #dbe2e8",
                  borderRadius: "4px",
                  backgroundColor: profile.id === activeProfileId ? "#dbeafe" : "white",
                }}
              >
                {editMode ? (
                  <input
                    key={profile.id}
                    type="text"
                    defaultValue={profile.name}
                    aria-label={`Profile name: ${profile.name}`}
                    data-tooltip="Change profile name"
                    onBlur={(event) => onRenameProfile(profile.id, event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                    }}
                    style={{ width: "100%", minWidth: 0, boxSizing: "border-box", padding: "7px", border: "1px solid #94a3b8", borderRadius: "4px", backgroundColor: "white", color: "#1e293b", fontSize: "12px", fontWeight: 600 }}
                  />
                ) : (
                  <button
                    className="ui-button"
                    type="button"
                    data-tooltip={`View ${profile.name}`}
                    onClick={() => onSelectProfile(profile.id)}
                    style={{ ...buttonStyle, minWidth: 0, border: "none", backgroundColor: "transparent", textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {profile.name}
                  </button>
                )}
                <button className="ui-button" type="button" data-tooltip={`Import CSV into ${profile.name}`} onClick={() => { setImportProfileId(profile.id); fileInputRef.current?.click(); }} style={{ ...buttonStyle, paddingInline: "7px" }}>Import</button>
                <button className="ui-button" type="button" data-tooltip={`Export ${profile.name} as CSV`} onClick={() => onExportProfile(profile.id)} style={{ ...buttonStyle, paddingInline: "7px" }}>Export</button>
              </div>
            ))}
          </div>
          <input ref={fileInputRef} type="file" accept=".csv,text/csv" onChange={handleFileChange} style={{ display: "none" }} />
        </div>
      )}
    </div>
  );
}

export default memo(TimelineControlsImpl);
