import { createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from 'app/store/store';
import type { SliceConfig } from 'app/store/types';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';

const zImageToPromptPreset = z.object({
  id: z.string(),
  name: z.string(),
  instruction: z.string(),
  imageName: z.string().nullable(),
});
type ImageToPromptPreset = z.infer<typeof zImageToPromptPreset>;

const zImageToPromptPresetsState = z.object({
  presets: z.array(zImageToPromptPreset),
  selectedPresetId: z.string().nullable(),
});
type ImageToPromptPresetsState = z.infer<typeof zImageToPromptPresetsState>;

const getInitialState = (): ImageToPromptPresetsState => ({
  presets: [],
  selectedPresetId: null,
});

const selectPresetById = (state: ImageToPromptPresetsState, id: string) =>
  state.presets.find((preset) => preset.id === id);

const slice = createSlice({
  name: 'imageToPromptPresets',
  initialState: getInitialState(),
  reducers: {
    imageToPromptPresetAdded: {
      reducer: (state, action: PayloadAction<ImageToPromptPreset>) => {
        state.presets.push(action.payload);
        state.selectedPresetId = action.payload.id;
      },
      prepare: (payload: { name: string; instruction: string }) => ({
        payload: { id: uuidv4(), name: payload.name, instruction: payload.instruction, imageName: null },
      }),
    },
    imageToPromptPresetInstructionUpdated: (state, action: PayloadAction<{ id: string; instruction: string }>) => {
      const { id, instruction } = action.payload;
      const preset = selectPresetById(state, id);
      if (!preset) {
        return;
      }
      preset.instruction = instruction;
    },
    imageToPromptPresetImageSet: (state, action: PayloadAction<{ id: string; imageName: string | null }>) => {
      const { id, imageName } = action.payload;
      const preset = selectPresetById(state, id);
      if (!preset) {
        return;
      }
      preset.imageName = imageName;
    },
    imageToPromptPresetDeleted: (state, action: PayloadAction<{ id: string }>) => {
      const { id } = action.payload;
      state.presets = state.presets.filter((preset) => preset.id !== id);
      if (state.selectedPresetId === id) {
        state.selectedPresetId = null;
      }
    },
    imageToPromptPresetSelected: (state, action: PayloadAction<{ id: string | null }>) => {
      state.selectedPresetId = action.payload.id;
    },
  },
});

export const {
  imageToPromptPresetAdded,
  imageToPromptPresetInstructionUpdated,
  imageToPromptPresetImageSet,
  imageToPromptPresetDeleted,
  imageToPromptPresetSelected,
} = slice.actions;

export const imageToPromptPresetsSliceConfig: SliceConfig<typeof slice> = {
  slice,
  schema: zImageToPromptPresetsState,
  getInitialState,
  persistConfig: {
    migrate: (state) => zImageToPromptPresetsState.parse(state),
  },
};

const selectImageToPromptPresetsSlice = (state: RootState) => state.imageToPromptPresets;
export const selectImageToPromptPresets = createSelector(selectImageToPromptPresetsSlice, (state) => state.presets);
export const selectImageToPromptSelectedPreset = createSelector(selectImageToPromptPresetsSlice, (state) =>
  state.selectedPresetId ? selectPresetById(state, state.selectedPresetId) : undefined
);
