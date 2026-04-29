#import "BoxViewComponentView.h"

#import <react/renderer/components/AppSpecs/ComponentDescriptors.h>
#import <react/renderer/components/AppSpecs/EventEmitters.h>
#import <react/renderer/components/AppSpecs/Props.h>
#import <react/renderer/components/AppSpecs/RCTComponentViewHelpers.h>

using namespace facebook::react;

// BoxView holds its `_color` state in an instance variable that is mutated
// only via the `setColor` Fabric Command. There is no prop carrying the
// color — that is intentional. The bug being demonstrated is that any
// imperative state set via a Command is silently lost when an ancestor
// flips `display` to `none` on iOS Fabric, because the differentiator
// emits REMOVE+DELETE for the underlying UIView and a fresh instance is
// constructed when `display` flips back.
//
// `+shouldBeRecycled` is set to NO so the bug isn't masked by Fabric's
// recycle pool reusing the same instance for the same component type.

@interface BoxViewComponentView () <RCTBoxViewViewProtocol>
@end

@implementation BoxViewComponentView {
  UIColor *_color;
  UIView *_box;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider
{
  return concreteComponentDescriptorProvider<BoxViewComponentDescriptor>();
}

+ (BOOL)shouldBeRecycled
{
  return NO;
}

- (instancetype)initWithFrame:(CGRect)frame
{
  if (self = [super initWithFrame:frame]) {
    static const auto defaultProps = std::make_shared<const BoxViewProps>();
    _props = defaultProps;

    _color = [UIColor whiteColor];
    _box = [[UIView alloc] init];
    _box.backgroundColor = _color;

    self.contentView = _box;
  }
  return self;
}

- (void)setColor:(NSString *)hex
{
  _color = [BoxViewComponentView colorFromHex:hex];
  _box.backgroundColor = _color;
}

- (void)handleCommand:(const NSString *)commandName args:(const NSArray *)args
{
  RCTBoxViewHandleCommand(self, commandName, args);
}

+ (UIColor *)colorFromHex:(NSString *)hex
{
  NSString *cleaned = [hex stringByReplacingOccurrencesOfString:@"#" withString:@""];
  unsigned int rgb = 0;
  [[NSScanner scannerWithString:cleaned] scanHexInt:&rgb];
  CGFloat r = ((rgb >> 16) & 0xFF) / 255.0;
  CGFloat g = ((rgb >> 8) & 0xFF) / 255.0;
  CGFloat b = (rgb & 0xFF) / 255.0;
  return [UIColor colorWithRed:r green:g blue:b alpha:1.0];
}

@end

