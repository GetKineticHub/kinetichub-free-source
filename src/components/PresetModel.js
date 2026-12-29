/**
 * Kinetic Preset Model (Global Module)
 * Version: 1.4.0
 *
 * The data half of the shared Visual Quick Presets: what a preset writes,
 * whether a block still matches one, and the guarantee that a preset never
 * writes a block's content. The picker half (tiles, undo, notes) is
 * PresetPicker.js; this module has no WordPress imports, so a block's
 * presets.js can build its model at load time and a plain Node test can load
 * it without stubs.
 *
 * It generalises the presets.js pattern Typography, Video Modal, Cursor Reveal
 * and Split Scroll shipped in 1.3.0, without changing it:
 *
 *  - A preset is a starting point, not a mode. Applying one writes a coherent
 *    bundle of the block's ordinary attributes, and every one of them stays
 *    editable afterwards. Nothing records which preset was used.
 *
 *  - Every bundle writes the same set of settings: `base` (the preset-
 *    controlled settings at their block defaults) with the preset's own
 *    values over it. Switching from one preset to another therefore never
 *    leaves an effect of the first behind. Settings outside that set are
 *    never touched.
 *
 *  - The current preset is derived, never stored: it is the first preset
 *    whose bundle the block's settings still equal (numbers within a small
 *    tolerance). Any manual change to a bundled setting makes it "Custom".
 *
 * New in the shared model:
 *
 *  - Nested paths. A value that is a plain object is merged into the stored
 *    object, never written over it, so a preset can set
 *    `style.color.background` and leave `style.spacing`, `style.border` and
 *    anything else under `style` exactly as the author set it. `undefined`
 *    at a leaf removes that one key; objects the removal leaves empty are
 *    dropped, so `style` never saves as `{}`. Arrays and every other value
 *    are leaves: written whole, compared whole.
 *
 *  - Content protection. A block passes `protectedKeys`: the attributes (or
 *    nested paths, `style.spacing`) a preset must never write -- its text,
 *    media, links, items, identifiers, and anything else the author owns.
 *    The model refuses to write them: a bundle never contains a protected
 *    path, or a path inside or around one, whatever a preset definition
 *    says. A definition that tries is reported in `violations`, which the
 *    contract test requires to be empty, so the mistake is caught before a
 *    build and never reaches the editor as a lost paragraph.
 *
 * Edition safety is the calling block's, exactly as in 1.3.0: PRO presets and
 * PRO-only base keys sit in PRO-only regions of the block's
 * presets.js and are removed at compile time from the FREE build. A FREE
 * preset therefore never writes a PRO key, and a PRO value stored on the
 * block stays stored (a later PRO editor shows "Custom" for it, which is
 * correct). Nothing here reads the edition, and nothing here needs a marker.
 *
 * Editor only; no WordPress imports.
 */

const isPlainObject = (value) => Object.prototype.toString.call(value) === '[object Object]';

const DEFAULT_TOLERANCE = 1e-6;

/**
 * Flatten a definition object into its leaf paths. A plain object is always
 * descended into; an empty one contributes nothing (writing `{}` is never a
 * way to clear a group -- that would wipe settings the preset does not own).
 *
 * @param {Object}   object Definition (base or a preset's values).
 * @param {string[]} prefix Path so far.
 * @param {Array}    out    Collected [path, value] pairs.
 * @return {Array} [path[], value] pairs.
 */
const leavesOf = (object, prefix = [], out = []) => {
    Object.keys(object || {}).forEach((name) => {
        const value = object[name];
        const path = prefix.concat(name);

        if (isPlainObject(value)) {
            leavesOf(value, path, out);
        } else {
            out.push([path, value]);
        }
    });

    return out;
};

const pathKey = (path) => path.join('.');

const isPrefix = (shorter, longer) => shorter.length <= longer.length && shorter.every((part, index) => longer[index] === part);

const readPath = (object, path) => path.reduce((value, part) => (isPlainObject(value) ? value[part] : undefined), object);

/**
 * Write one leaf into a (possibly absent) stored object without mutating it.
 * Returns undefined when the write leaves the object empty, so a removal
 * never leaves an empty `{}` behind.
 *
 * @param {*}        stored The stored value at this level.
 * @param {string[]} path   Remaining path, at least one part.
 * @param {*}        value  Leaf value; undefined removes the key.
 * @return {Object|undefined} The new object at this level.
 */
const writePath = (stored, path, value) => {
    const [head, ...rest] = path;
    const object = isPlainObject(stored) ? { ...stored } : {};
    const next = rest.length ? writePath(object[head], rest, value) : value;

    if (next === undefined) {
        delete object[head];
    } else {
        object[head] = next;
    }

    return Object.keys(object).length ? object : undefined;
};

/**
 * Equality for matching: numbers within the tolerance (a RangeControl can
 * store 0.30000000000000004), arrays and plain objects element by element,
 * everything else strictly. `undefined` equals an absent key, never `null`.
 *
 * @param {*}      a         Stored value.
 * @param {*}      b         Definition value.
 * @param {number} tolerance Numeric tolerance.
 * @return {boolean} Whether they count as equal.
 */
const sameValue = (a, b, tolerance) => {
    if (typeof a === 'number' && typeof b === 'number') {
        return Math.abs(a - b) <= tolerance;
    }

    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((item, index) => sameValue(item, b[index], tolerance));
    }

    if (isPlainObject(a) && isPlainObject(b)) {
        const keys = Object.keys(a).filter((key) => a[key] !== undefined);
        const other = Object.keys(b).filter((key) => b[key] !== undefined);

        return keys.length === other.length && keys.every((key) => sameValue(a[key], b[key], tolerance));
    }

    return a === b;
};

/**
 * Build a block's preset model.
 *
 * @param {Object}   config
 * @param {Object}   config.base          The preset-controlled settings at their block defaults.
 * @param {Object}   config.presets       key -> { needs?, values } where values is an object, or a
 *                                        function of the current attributes returning one (for a
 *                                        bundle that depends on a setting the preset does not own,
 *                                        such as Split Scroll's pinned side). Key order is tile order.
 * @param {string[]} config.protectedKeys Attribute names or dotted paths a preset must never write.
 * @param {number}   config.tolerance     Numeric match tolerance.
 * @return {Object} The model.
 */
export const createPresetModel = ({ base = {}, presets = {}, protectedKeys = [], tolerance = DEFAULT_TOLERANCE } = {}) => {
    const keys = Object.keys(presets);
    const protectedPaths = protectedKeys.map((key) => String(key).split('.'));
    const isProtected = (path) => protectedPaths.some((guard) => isPrefix(guard, path) || isPrefix(path, guard));
    const baseLeaves = leavesOf(base);
    const baseKeys = new Set(baseLeaves.map(([path]) => pathKey(path)));

    const valuesOf = (key, attributes) => {
        const values = presets[key] && presets[key].values;

        return typeof values === 'function' ? values(attributes || {}) || {} : values || {};
    };

    /*
     * The full definition of a preset as [path, value] leaves: the base with
     * the preset's leaves over it, in a stable order. Protected leaves are
     * NOT filtered here -- that is the bundle's job -- so `violations` can
     * see exactly what a definition asks for.
     */
    const rawDefinition = (key, attributes) => {
        const merged = new Map(baseLeaves.map(([path, value]) => [pathKey(path), [path, value]]));

        leavesOf(valuesOf(key, attributes)).forEach(([path, value]) => merged.set(pathKey(path), [path, value]));

        return [...merged.values()];
    };

    const definition = (key, attributes) => (presets[key] ? rawDefinition(key, attributes).filter(([path]) => !isProtected(path)) : []);

    /**
     * The attribute patch a preset writes, ready for setAttributes: top-level
     * keys only, each nested object already merged with what is stored.
     *
     * @param {string} key        Preset key.
     * @param {Object} attributes The block's current attributes.
     * @return {Object} The patch ({} for an unknown key).
     */
    const bundle = (key, attributes = {}) => {
        const patch = {};

        definition(key, attributes).forEach(([path, value]) => {
            const [name, ...rest] = path;

            if (!rest.length) {
                patch[name] = value;
                return;
            }

            const stored = Object.prototype.hasOwnProperty.call(patch, name) ? patch[name] : attributes[name];

            patch[name] = writePath(stored, rest, value);
        });

        return patch;
    };

    const matchesLeaves = (leaves, attributes) => leaves.every(([path, value]) => sameValue(readPath(attributes, path), value, tolerance));

    /**
     * @param {Object} attributes The block's current attributes.
     * @return {string} The first preset the block still matches, or ''.
     */
    const match = (attributes = {}) => keys.find((key) => matchesLeaves(definition(key, attributes), attributes)) || '';

    /**
     * Whether every preset-controlled setting is still at its base value --
     * a block nobody has styled yet. The picker calls this "Default" rather
     * than "Custom" when no preset matches.
     *
     * @param {Object} attributes The block's current attributes.
     * @return {boolean} True at the base.
     */
    const matchesBase = (attributes = {}) => matchesLeaves(baseLeaves.filter(([path]) => !isProtected(path)), attributes);

    const needs = (key) => (presets[key] && presets[key].needs) || null;

    /*
     * Definition mistakes, for the contract test (which requires none):
     *   protected   -- a definition writes a protected path, or a path inside or around one;
     *   not-in-base -- a preset writes a setting the base does not reset, so switching from
     *                  this preset to another would leave its effect behind;
     *   shape       -- one leaf path is a prefix of another (an object and a value at once).
     * Function presets are checked against empty attributes; the contract test
     * also checks them against real fixtures.
     */
    const violations = [];
    const report = (type, preset, path) => violations.push({ type, preset, path: pathKey(path) });

    baseLeaves.forEach(([path]) => {
        if (isProtected(path)) {
            report('protected', '(base)', path);
        }
    });

    keys.forEach((key) => {
        let leaves;

        try {
            leaves = leavesOf(valuesOf(key, {}));
        } catch (error) {
            violations.push({ type: 'throws', preset: key, path: String(error && error.message) });
            return;
        }

        leaves.forEach(([path]) => {
            if (isProtected(path)) {
                report('protected', key, path);
            } else if (!baseKeys.has(pathKey(path))) {
                report('not-in-base', key, path);
            }
        });

        const all = rawDefinition(key, {}).map(([path]) => path);

        all.forEach((path) => {
            if (all.some((other) => other !== path && isPrefix(path, other))) {
                report('shape', key, path);
            }
        });
    });

    return {
        keys,
        base,
        presets,
        protectedKeys: [...protectedKeys],
        has: (key) => keys.includes(key),
        needs,
        definition,
        bundle,
        match,
        matchesBase,
        violations,
    };
};

export default createPresetModel;
