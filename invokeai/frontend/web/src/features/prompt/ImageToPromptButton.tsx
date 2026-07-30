import type { SystemStyleObject } from '@invoke-ai/ui-library';
import {
  Button,
  ButtonGroup,
  Flex,
  IconButton,
  Image,
  Input,
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverContent,
  PopoverTrigger,
  Portal,
  Select,
  spinAnimation,
  Text,
  Textarea,
  Tooltip,
} from '@invoke-ai/ui-library';
import { useAppDispatch, useAppSelector } from 'app/store/storeHooks';
import { useDisclosure } from 'common/hooks/useBoolean';
import { useImageUploadButton } from 'common/hooks/useImageUploadButton';
import { positivePromptChanged, selectPositivePrompt } from 'features/controlLayers/store/paramsSlice';
import { setInstallModelsTabByName } from 'features/modelManagerV2/store/installModelsStore';
import { ModelPicker } from 'features/parameters/components/ModelPicker';
import { ImageToPromptPresets } from 'features/prompt/ImageToPromptPresets';
import { setPromptUndo } from 'features/prompt/promptUndo';
import { navigationApi } from 'features/ui/layouts/navigation-api';
import type { ChangeEvent } from 'react';
import { memo, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PiArrowCounterClockwiseBold, PiImageBold } from 'react-icons/pi';
import { useGetLmStudioModelsQuery, useImageToPromptMutation } from 'services/api/endpoints/utilities';
import { useLlavaModels } from 'services/api/hooks/modelsByType';
import type { AnyModelConfig, ImageDTO } from 'services/api/types';

const loadingStyles: SystemStyleObject = {
  svg: { animation: spinAnimation },
};

// Which backend served the last image-to-prompt request, plus the last instruction, LM Studio
// URL, and LM Studio model name typed by the user - all remembered across sessions so the panel
// reopens the way it was left. The "reset" button restores each field to its DEFAULT_* value below.
const LS_BACKEND_KEY = 'invokeai_imageToPrompt_backend';
const LS_INSTRUCTION_KEY = 'invokeai_imageToPrompt_instruction';
const LS_LMSTUDIO_URL_KEY = 'invokeai_imageToPrompt_lmstudioUrl';
const LS_LMSTUDIO_MODEL_KEY = 'invokeai_imageToPrompt_lmstudioModel';

const DEFAULT_INSTRUCTION =
  'Write a Stable Diffusion prompt describing this image. Output ONLY comma-separated keywords ' +
  'in this order: subject, style or medium, lighting or composition, a few important details. ' +
  'No full sentences, no markdown, no headings, no commentary — output just the keyword list ' +
  'itself and nothing else.';
const DEFAULT_LMSTUDIO_URL = 'http://localhost:1234/v1';
// No model is preselected - LM Studio's loaded models are fetched into a dropdown (see
// lmStudioModelOptions below) and the user picks one explicitly.
const DEFAULT_LMSTUDIO_MODEL = '';

type ImageToPromptBackend = 'local' | 'lmstudio';

const getInitialBackend = (): ImageToPromptBackend => {
  return localStorage.getItem(LS_BACKEND_KEY) === 'local' ? 'local' : 'lmstudio';
};

type EditableSettingProps = {
  label: string;
  value: string;
  defaultValue: string;
  placeholder?: string;
  multiline?: boolean;
  /** When provided, the field renders as a Select over these options instead of a free-text input. */
  options?: string[];
  helperText?: string;
  onChange: (value: string) => void;
  onReset: () => void;
};

// A label, an always-editable field (type directly into it, no extra step), and a "reset" button
// that overwrites the field with the server's actual default value.
const EditableSetting = memo(
  ({
    label,
    value,
    defaultValue,
    placeholder,
    multiline,
    options,
    helperText,
    onChange,
    onReset,
  }: EditableSettingProps) => {
    const { t } = useTranslation();

    const handleChange = useCallback(
      (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => onChange(e.target.value),
      [onChange]
    );

    return (
      <Flex flexDir="column" gap={1}>
        <Flex alignItems="center" justifyContent="space-between">
          <Text fontSize="sm" color="base.300">
            {label}
          </Text>
          <Tooltip label={t('prompt.resetToDefault')}>
            <IconButton
              aria-label={t('prompt.resetToDefault')}
              icon={<PiArrowCounterClockwiseBold />}
              size="xs"
              variant="ghost"
              isDisabled={value === defaultValue}
              onClick={onReset}
            />
          </Tooltip>
        </Flex>
        {multiline ? (
          <Textarea
            size="sm"
            rows={3}
            resize="vertical"
            placeholder={placeholder}
            value={value}
            onChange={handleChange}
          />
        ) : options && options.length > 0 ? (
          <Select size="sm" placeholder={placeholder} value={value} onChange={handleChange}>
            {options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
        ) : (
          <Input size="sm" placeholder={placeholder} value={value} onChange={handleChange} />
        )}
        {helperText && (
          <Text fontSize="xs" color="warning.300">
            {helperText}
          </Text>
        )}
      </Flex>
    );
  }
);
EditableSetting.displayName = 'EditableSetting';

type Props = {
  droppedImage?: ImageDTO;
  onClearDroppedImage?: () => void;
};

export const ImageToPromptButton = memo(({ droppedImage, onClearDroppedImage }: Props) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const currentPrompt = useAppSelector(selectPositivePrompt);
  const [modelConfigs] = useLlavaModels();
  const popover = useDisclosure(false);
  const [backend, setBackend] = useState<ImageToPromptBackend>(getInitialBackend);
  const [selectedModel, setSelectedModel] = useState<AnyModelConfig | undefined>(undefined);
  const [uploadedImage, setUploadedImage] = useState<ImageDTO | undefined>(undefined);
  const [instruction, setInstruction] = useState<string>(
    () => localStorage.getItem(LS_INSTRUCTION_KEY) ?? DEFAULT_INSTRUCTION
  );
  const [lmstudioUrl, setLmstudioUrl] = useState<string>(
    () => localStorage.getItem(LS_LMSTUDIO_URL_KEY) ?? DEFAULT_LMSTUDIO_URL
  );
  const [lmstudioModel, setLmstudioModel] = useState<string>(
    () => localStorage.getItem(LS_LMSTUDIO_MODEL_KEY) ?? DEFAULT_LMSTUDIO_MODEL
  );
  const [imageToPrompt, { isLoading }] = useImageToPromptMutation();
  const { data: lmStudioModelsData } = useGetLmStudioModelsQuery(
    { lmstudioUrl: lmstudioUrl.trim() || undefined },
    { skip: backend !== 'lmstudio' || !popover.isOpen }
  );
  const lmStudioModelOptions = lmStudioModelsData?.models ?? [];

  const hasModels = modelConfigs.length > 0;

  const handleModelChange = useCallback((model: AnyModelConfig) => {
    setSelectedModel(model);
  }, []);

  const handleBackendChange = useCallback((next: ImageToPromptBackend) => {
    setBackend(next);
    localStorage.setItem(LS_BACKEND_KEY, next);
  }, []);

  const handleInstructionChange = useCallback((value: string) => {
    setInstruction(value);
    localStorage.setItem(LS_INSTRUCTION_KEY, value);
  }, []);
  const handleInstructionReset = useCallback(() => {
    setInstruction(DEFAULT_INSTRUCTION);
    localStorage.setItem(LS_INSTRUCTION_KEY, DEFAULT_INSTRUCTION);
  }, []);

  const handleLmstudioUrlChange = useCallback((value: string) => {
    setLmstudioUrl(value);
    localStorage.setItem(LS_LMSTUDIO_URL_KEY, value);
  }, []);
  const handleLmstudioUrlReset = useCallback(() => {
    setLmstudioUrl(DEFAULT_LMSTUDIO_URL);
    localStorage.setItem(LS_LMSTUDIO_URL_KEY, DEFAULT_LMSTUDIO_URL);
  }, []);

  const handleLmstudioModelChange = useCallback((value: string) => {
    setLmstudioModel(value);
    localStorage.setItem(LS_LMSTUDIO_MODEL_KEY, value);
  }, []);
  const handleLmstudioModelReset = useCallback(() => {
    setLmstudioModel(DEFAULT_LMSTUDIO_MODEL);
    localStorage.setItem(LS_LMSTUDIO_MODEL_KEY, DEFAULT_LMSTUDIO_MODEL);
  }, []);

  const handleImageUpload = useCallback((imageDTO: ImageDTO) => {
    setUploadedImage(imageDTO);
  }, []);

  // When a gallery image is dropped onto the prompt box, auto-open and set the image
  useEffect(() => {
    if (droppedImage) {
      setUploadedImage(droppedImage);
      popover.open();
      onClearDroppedImage?.();
    }
  }, [droppedImage, onClearDroppedImage, popover]);

  const { getUploadButtonProps, getUploadInputProps } = useImageUploadButton({
    allowMultiple: false,
    onUpload: handleImageUpload,
  });

  const isGenerateDisabled =
    !uploadedImage || (backend === 'local' && !selectedModel) || (backend === 'lmstudio' && !lmstudioModel.trim());

  const handleGenerate = useCallback(async () => {
    if (isGenerateDisabled || !uploadedImage) {
      return;
    }
    try {
      const result = await imageToPrompt({
        image_name: uploadedImage.image_name,
        backend,
        model_key: backend === 'local' ? selectedModel?.key : undefined,
        lmstudio_url: backend === 'lmstudio' ? lmstudioUrl.trim() || DEFAULT_LMSTUDIO_URL : undefined,
        lmstudio_model: backend === 'lmstudio' ? lmstudioModel.trim() : undefined,
        instruction: instruction.trim() || DEFAULT_INSTRUCTION,
      }).unwrap();
      if (result.prompt) {
        setPromptUndo(currentPrompt);
        dispatch(positivePromptChanged(result.prompt));
      }
      popover.close();
      setUploadedImage(undefined);
    } catch {
      // Error is handled by RTK Query
    }
  }, [
    isGenerateDisabled,
    backend,
    selectedModel,
    uploadedImage,
    instruction,
    lmstudioUrl,
    lmstudioModel,
    imageToPrompt,
    dispatch,
    popover,
    currentPrompt,
  ]);

  const handleClose = useCallback(() => {
    popover.close();
    setUploadedImage(undefined);
  }, [popover]);

  const handleOpenModelManager = useCallback(() => {
    handleClose();
    navigationApi.switchToTab('models');
    setInstallModelsTabByName('starterModels');
  }, [handleClose]);

  return (
    <Popover
      isOpen={popover.isOpen}
      onOpen={popover.open}
      onClose={handleClose}
      placement="left-start"
      isLazy
      closeOnBlur={false}
    >
      <PopoverTrigger>
        <span>
          <Tooltip label={t('prompt.imageToPrompt')}>
            <IconButton
              size="sm"
              variant="promptOverlay"
              aria-label={t('prompt.imageToPrompt')}
              icon={<PiImageBold />}
              sx={isLoading ? loadingStyles : undefined}
              isDisabled={isLoading}
            />
          </Tooltip>
        </span>
      </PopoverTrigger>
      <Portal>
        <PopoverContent p={3} w={350}>
          <PopoverArrow />
          <PopoverBody p={0}>
            <Flex flexDir="column" gap={3}>
              <Text fontWeight="semibold" fontSize="sm">
                {t('prompt.imageToPrompt')}
              </Text>
              <ButtonGroup size="sm" isAttached>
                <Button
                  flexGrow={1}
                  variant={backend === 'lmstudio' ? 'solid' : 'outline'}
                  colorScheme="invokeBlue"
                  onClick={() => handleBackendChange('lmstudio')}
                >
                  {t('prompt.backendLmStudio')}
                </Button>
                <Button
                  flexGrow={1}
                  variant={backend === 'local' ? 'solid' : 'outline'}
                  colorScheme="invokeBlue"
                  onClick={() => handleBackendChange('local')}
                >
                  {t('prompt.backendLocal')}
                </Button>
              </ButtonGroup>
              {backend === 'local' &&
                (hasModels ? (
                  <ModelPicker
                    pickerId="image-to-prompt-model"
                    modelConfigs={modelConfigs}
                    selectedModelConfig={selectedModel}
                    onChange={handleModelChange}
                    placeholder={t('prompt.selectVisionModel')}
                  />
                ) : (
                  <Flex flexDir="column" gap={2}>
                    <Text fontSize="sm" color="base.300">
                      {t('prompt.noVisionModelInstalledDescription')}
                    </Text>
                    <Button size="sm" colorScheme="invokeBlue" onClick={handleOpenModelManager}>
                      {t('prompt.openModelManager')}
                    </Button>
                  </Flex>
                ))}
              {backend === 'lmstudio' && (
                <>
                  <EditableSetting
                    label={t('prompt.lmstudioUrl')}
                    value={lmstudioUrl}
                    defaultValue={DEFAULT_LMSTUDIO_URL}
                    placeholder={DEFAULT_LMSTUDIO_URL}
                    onChange={handleLmstudioUrlChange}
                    onReset={handleLmstudioUrlReset}
                  />
                  <EditableSetting
                    label={t('prompt.lmstudioModel')}
                    value={lmstudioModel}
                    defaultValue={DEFAULT_LMSTUDIO_MODEL}
                    placeholder={t('prompt.selectLmStudioModel')}
                    options={lmStudioModelOptions}
                    helperText={lmStudioModelsData?.error ?? undefined}
                    onChange={handleLmstudioModelChange}
                    onReset={handleLmstudioModelReset}
                  />
                </>
              )}
              <EditableSetting
                label={t('prompt.customInstruction')}
                value={instruction}
                defaultValue={DEFAULT_INSTRUCTION}
                placeholder={t('prompt.customInstructionPlaceholder')}
                multiline
                onChange={handleInstructionChange}
                onReset={handleInstructionReset}
              />
              <ImageToPromptPresets instruction={instruction} onLoadInstruction={handleInstructionChange} />
              <Flex gap={2} alignItems="center">
                <Button size="sm" variant="outline" flexGrow={1} {...getUploadButtonProps()}>
                  {uploadedImage ? t('prompt.changeImage') : t('prompt.uploadImage')}
                </Button>
                <input {...getUploadInputProps()} />
                {uploadedImage && (
                  <Image
                    src={uploadedImage.image_url}
                    alt="Uploaded"
                    boxSize={10}
                    objectFit="cover"
                    borderRadius="base"
                  />
                )}
              </Flex>
              <Button
                size="sm"
                colorScheme="invokeBlue"
                onClick={handleGenerate}
                isLoading={isLoading}
                isDisabled={isGenerateDisabled}
              >
                {t('prompt.generatePrompt')}
              </Button>
            </Flex>
          </PopoverBody>
        </PopoverContent>
      </Portal>
    </Popover>
  );
});

ImageToPromptButton.displayName = 'ImageToPromptButton';
