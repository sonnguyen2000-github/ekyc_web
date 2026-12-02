interface CardCaptureGuideProps {
  expectedPose: 'FRONT' | 'BACK';
}

export function CardCaptureGuide({ expectedPose }: CardCaptureGuideProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 p-2.5 sm:flex-row sm:justify-between sm:gap-4 sm:px-4 sm:py-3">
      <div className="flex items-center gap-2.5">
        <img
          src={
            expectedPose === 'FRONT'
              ? '/images/img_frontside_select.png'
              : '/images/img_backside_select.png'
          }
          alt={expectedPose === 'FRONT' ? 'Mặt trước thẻ' : 'Mặt sau thẻ'}
          className="h-11 w-auto shrink-0 rounded-md object-contain sm:h-12"
        />
        <span className="text-xs font-medium text-slate-300">
          {expectedPose === 'FRONT' ? 'Mặt trước' : 'Mặt sau'}
        </span>
      </div>

      <img
        src="/images/img_warning_cardscan_vi.png"
        alt="Hướng dẫn chụp CCCD đúng cách"
        className="max-h-20 w-full max-w-[360px] rounded-lg object-contain sm:max-h-24"
      />
    </div>
  );
}
