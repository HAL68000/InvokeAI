import { Flex, IconButton, Input, Select, Text, Tooltip } from '@invoke-ai/ui-library';
import { useAppDispatch, useAppSelector } from 'app/store/storeHooks';
import type { SetImageToPromptPresetImageDndTargetData } from 'features/dnd/dnd';
import { setImageToPromptPresetImageDndTarget } from 'features/dnd/dnd';
import { DndDropTarget } from 'features/dnd/DndDropTarget';
import { DndImage } from 'features/dnd/DndImage';
import { DndImageIcon } from 'features/dnd/DndImageIcon';
import {
  imageToPromptPresetAdded,
  imageToPromptPresetDeleted,
  imageToPromptPresetImageSet,
  imageToPromptPresetInstructionUpdated,
  imageToPromptPresetSelected,
  selectImageToPromptPresets,
  selectImageToPromptSelectedPreset,
} from 'features/prompt/store/imageToPromptPresetsSlice';
import type { ChangeEvent, KeyboardEvent } from 'react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PiCheckBold, PiFloppyDiskBold, PiPlusBold, PiTrashBold, PiXBold } from 'react-icons/pi';
import { useImageDTO } from 'services/api/endpoints/images';

type Props = {
  instruction: string;
  onLoadInstruction: (instruction: string) => void;
};

export const ImageToPromptPresets = memo(({ instruction, onLoadInstruction }: Props) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const presets = useAppSelector(selectImageToPromptPresets);
  const selectedPreset = useAppSelector(selectImageToPromptSelectedPreset);
  const presetImageDTO = useImageDTO(selectedPreset?.imageName);
  const [isAdding, setIsAdding] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  const dndTargetData = useMemo<SetImageToPromptPresetImageDndTargetData | undefined>(
    () => (selectedPreset ? setImageToPromptPresetImageDndTarget.getData({ presetId: selectedPreset.id }) : undefined),
    [selectedPreset]
  );

  const handleSelectChange = useCallback(
    (e: ChangeEvent<HTMLSelectElement>) => {
      const id = e.target.value;
      if (!id) {
        dispatch(imageToPromptPresetSelected({ id: null }));
        return;
      }
      const preset = presets.find((p) => p.id === id);
      if (!preset) {
        return;
      }
      dispatch(imageToPromptPresetSelected({ id }));
      onLoadInstruction(preset.instruction);
    },
    [dispatch, onLoadInstruction, presets]
  );

  const handleStartAdding = useCallback(() => {
    setNewPresetName('');
    setIsAdding(true);
  }, []);

  const handleCancelAdding = useCallback(() => {
    setIsAdding(false);
    setNewPresetName('');
  }, []);

  const handleNewPresetNameChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setNewPresetName(e.target.value);
  }, []);

  const handleConfirmAdding = useCallback(() => {
    const name = newPresetName.trim();
    if (!name) {
      return;
    }
    dispatch(imageToPromptPresetAdded({ name, instruction }));
    setIsAdding(false);
    setNewPresetName('');
  }, [dispatch, instruction, newPresetName]);

  const handleNewPresetNameKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        handleConfirmAdding();
      } else if (e.key === 'Escape') {
        handleCancelAdding();
      }
    },
    [handleCancelAdding, handleConfirmAdding]
  );

  const handleUpdatePreset = useCallback(() => {
    if (!selectedPreset) {
      return;
    }
    dispatch(imageToPromptPresetInstructionUpdated({ id: selectedPreset.id, instruction }));
  }, [dispatch, instruction, selectedPreset]);

  const handleDeletePreset = useCallback(() => {
    if (!selectedPreset) {
      return;
    }
    dispatch(imageToPromptPresetDeleted({ id: selectedPreset.id }));
  }, [dispatch, selectedPreset]);

  const handleRemovePresetImage = useCallback(() => {
    if (!selectedPreset) {
      return;
    }
    dispatch(imageToPromptPresetImageSet({ id: selectedPreset.id, imageName: null }));
  }, [dispatch, selectedPreset]);

  const isDirty = Boolean(selectedPreset) && selectedPreset?.instruction !== instruction;

  return (
    <Flex flexDir="column" gap={1}>
      <Flex alignItems="center" justifyContent="space-between">
        <Text fontSize="sm" color="base.300">
          {t('prompt.presetLabel')}
        </Text>
        <Tooltip label={t('prompt.newPreset')}>
          <IconButton
            aria-label={t('prompt.newPreset')}
            icon={<PiPlusBold />}
            size="xs"
            variant="ghost"
            onClick={handleStartAdding}
          />
        </Tooltip>
      </Flex>
      {isAdding && (
        <Flex gap={1} alignItems="center">
          <Input
            size="sm"
            autoFocus
            placeholder={t('prompt.presetNamePlaceholder')}
            value={newPresetName}
            onChange={handleNewPresetNameChange}
            onKeyDown={handleNewPresetNameKeyDown}
          />
          <IconButton
            aria-label={t('common.save')}
            icon={<PiCheckBold />}
            size="xs"
            colorScheme="invokeBlue"
            isDisabled={!newPresetName.trim()}
            onClick={handleConfirmAdding}
          />
          <IconButton
            aria-label={t('common.cancel')}
            icon={<PiXBold />}
            size="xs"
            variant="ghost"
            onClick={handleCancelAdding}
          />
        </Flex>
      )}
      <Flex gap={2} alignItems="center">
        <Select size="sm" value={selectedPreset?.id ?? ''} onChange={handleSelectChange} flexGrow={1}>
          <option value="">{t('prompt.presetCustom')}</option>
          {presets.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </Select>
        {selectedPreset && (
          <>
            <Tooltip label={t('prompt.updatePreset')}>
              <IconButton
                aria-label={t('prompt.updatePreset')}
                icon={<PiFloppyDiskBold />}
                size="sm"
                variant="ghost"
                isDisabled={!isDirty}
                onClick={handleUpdatePreset}
              />
            </Tooltip>
            <Tooltip label={t('prompt.deletePreset')}>
              <IconButton
                aria-label={t('prompt.deletePreset')}
                icon={<PiTrashBold />}
                size="sm"
                variant="ghost"
                colorScheme="error"
                onClick={handleDeletePreset}
              />
            </Tooltip>
          </>
        )}
      </Flex>
      {selectedPreset ? (
        <Flex gap={2} alignItems="center">
          <Flex position="relative" w={12} h={12} flexShrink={0}>
            {presetImageDTO ? (
              <DndImage imageDTO={presetImageDTO} borderRadius="base" />
            ) : (
              <Flex
                w="full"
                h="full"
                borderRadius="base"
                borderWidth={1}
                borderStyle="dashed"
                borderColor="base.600"
                alignItems="center"
                justifyContent="center"
              />
            )}
            {presetImageDTO && (
              <Flex position="absolute" top={0} insetInlineEnd={0}>
                <DndImageIcon
                  onClick={handleRemovePresetImage}
                  icon={<PiXBold size={12} />}
                  tooltip={t('prompt.removePresetImage')}
                />
              </Flex>
            )}
            {dndTargetData && (
              <DndDropTarget
                dndTarget={setImageToPromptPresetImageDndTarget}
                dndTargetData={dndTargetData}
                label={t('gallery.drop')}
              />
            )}
          </Flex>
          <Text fontSize="xs" color="base.400">
            {t('prompt.presetImageHint')}
          </Text>
        </Flex>
      ) : (
        <Text fontSize="xs" color="base.400">
          {t('prompt.presetSelectToAttachImage')}
        </Text>
      )}
    </Flex>
  );
});

ImageToPromptPresets.displayName = 'ImageToPromptPresets';
