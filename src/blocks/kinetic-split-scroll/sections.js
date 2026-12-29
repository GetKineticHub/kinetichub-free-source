/**
 * Kinetic Split Scroll - Section rule
 *
 * The one definition of what a "section" is in Section Sync. The frontend
 * engine, the mobile inline media and the editor's mapping list all ask this
 * module, so the media a reader sees for a section on desktop, the media
 * placed beside it on a phone and the media the editor says it maps to can
 * never disagree.
 *
 * The input is one descriptor per top-level child of the scrolling column, in
 * document order:
 *
 *   { kind: 'group' | 'spacer' | 'item', hasContent: boolean }
 *
 * Rules, first match wins:
 *
 *   1. Groups. If any top-level child is a Group, every top-level Group is a
 *      section and its top is where the section starts. Any other top-level
 *      block (a Spacer, a stray paragraph) belongs to the section before it;
 *      blocks ahead of the first Group belong to the first section.
 *   2. Spacers. Otherwise, if there is a Spacer, the blocks between Spacers
 *      form a section - the grouping the mobile inline media has always used.
 *      Blocks without readable content or media are skipped.
 *   3. Blocks. Otherwise every block with content is its own section.
 *
 * Section i shows media i. A section past the last media keeps the last
 * media; media past the last section is not shown.
 *
 * No WordPress or DOM imports: the callers build the descriptors.
 */

export const buildSections = (descriptors) => {
    const list = Array.isArray(descriptors) ? descriptors : [];

    if (list.some((item) => item && item.kind === 'group')) {
        const sections = [];
        const leading = [];

        list.forEach((item, index) => {
            if (item.kind === 'group') {
                sections.push({ anchor: index, members: [index] });
                return;
            }

            if (sections.length) {
                sections[sections.length - 1].members.push(index);
            } else {
                leading.push(index);
            }
        });

        if (leading.length) {
            sections[0].members = leading.concat(sections[0].members);
        }

        return { rule: 'groups', sections };
    }

    if (list.some((item) => item && item.kind === 'spacer')) {
        const sections = [];
        let run = [];

        const close = () => {
            if (run.length) {
                sections.push({ anchor: run[0], members: run });
            }
            run = [];
        };

        list.forEach((item, index) => {
            if (item.kind === 'spacer') {
                close();
                return;
            }

            if (item.hasContent) {
                run.push(index);
            }
        });
        close();

        return { rule: 'spacers', sections };
    }

    const sections = [];

    list.forEach((item, index) => {
        if (item && item.hasContent) {
            sections.push({ anchor: index, members: [index] });
        }
    });

    return { rule: 'blocks', sections };
};

// How many media items Section Sync can show: one per section, never more than exist.
export const shownMediaCount = (mediaCount, sectionCount) => {
    if (mediaCount < 1) {
        return 0;
    }

    return Math.max(1, Math.min(mediaCount, sectionCount));
};

/*
 * Stack into Place (1.4.0) docks each section as one box, so it applies only
 * when every top-level child of the content column is a section of its own:
 * one Group per section, or one block per section when there are no Groups or
 * Spacers. A stray block beside the Groups, a Spacer run or an empty block
 * would sit in the flow between the docked boxes, so the block then scrolls
 * naturally instead. The frontend and the editor's warning both ask this.
 */
export const isStackable = (descriptors, sections) => {
    const list = Array.isArray(descriptors) ? descriptors : [];
    const found = Array.isArray(sections) ? sections : [];

    return found.length > 0
        && found.length === list.length
        && found.every((section) => section.members.length === 1);
};

// The media a section shows: its own, or the last one for a section past the end.
export const mediaForSection = (sectionIndex, shownCount) => {
    if (shownCount < 1) {
        return -1;
    }

    return Math.max(0, Math.min(sectionIndex, shownCount - 1));
};
